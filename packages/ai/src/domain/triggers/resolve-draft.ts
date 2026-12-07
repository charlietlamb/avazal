import type {
  Described,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import type { PromptRef } from "@avazal/schema/ambient/triggers/prompt";
import {
  type ReportRoute,
  sourceOf,
  TriggerDraft,
  type TriggerScope,
  type TriggerWhen,
  watchingUpdates,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { ANY } from "@avazal/triggers/schema/selection";
import { nameFrom } from "@avazal/triggers/schema/trigger-text";
import { Either, Option, ParseResult, Schema } from "effect";
import type { Directory } from "./directory";
import { clarify, type Resolution } from "./pick-named";
import { agentWord, resolveAgent } from "./resolve-agent";
import { messageConditions } from "./resolve-conditions";
import { anchored, checkRefs } from "./resolve-refs";
import { resolveRoutes } from "./resolve-routes";
import { scheduleWhen } from "./resolve-schedule";
import { guardPosts, postsInSharedPlace } from "./route-checks";

export interface ResolveContext {
  readonly current: Option.Option<TriggerDraft>;
  readonly directory: Directory;
  readonly refs: readonly PromptRef[];
  readonly scope: TriggerScope;
  readonly text: string;
}

export interface Resolved {
  readonly draft: TriggerDraft;
  readonly notes: readonly string[];
  readonly unsupported: readonly string[];
}

const keptGithub = (current: Option.Option<TriggerDraft>) =>
  Option.toArray(
    Option.flatMap(current, ({ when }) => sourceOf(when, "Github"))
  );

const resolvedWhen = (
  when: DescribedWhen,
  { current, directory }: Pick<ResolveContext, "current" | "directory">,
  routes: readonly ReportRoute[]
): Resolution<TriggerWhen> =>
  when.kind === "schedule"
    ? Either.map(scheduleWhen(when, directory), (schedule) => whenOf(schedule))
    : Either.map(
        messageConditions(when, directory),
        (stated): TriggerWhen => ({
          sources: [
            {
              _tag: "Message",
              events: Option.match(
                Option.flatMap(current, ({ when: saved }) =>
                  sourceOf(saved, "Message")
                ),
                { onNone: () => ANY, onSome: ({ events }) => events }
              ),
              conditions: watchingUpdates(stated, routes),
            },
            ...keptGithub(current),
          ],
          fitsPrompt: when.every !== true,
        })
      );

const validated = (candidate: TriggerDraft): Resolution<TriggerDraft> =>
  Schema.validateEither(TriggerDraft)(candidate).pipe(
    Either.mapLeft((error) =>
      clarify(
        ParseResult.ArrayFormatter.formatErrorSync(error)[0]?.message ??
          "That isn't a rule I can save."
      )
    )
  );

export const resolveDescribed = (
  structure: Described,
  { current, directory, refs, scope, text }: ResolveContext
): Resolution<Resolved> =>
  Either.gen(function* () {
    yield* checkRefs(refs, directory);
    const described = anchored(structure, refs, directory.me);
    const agent = yield* resolveAgent(
      described.agent,
      scope === "team"
        ? directory.keys.filter(({ shared }) => shared)
        : directory.keys
    );
    const routes = yield* resolveRoutes(described.routes, directory);
    const when = yield* resolvedWhen(
      described.when,
      { current, directory },
      routes
    );
    const guarded = guardPosts(text, current, routes);
    const draft = yield* validated({
      name: nameFrom(text),
      scope,
      when,
      agent,
      prompt: text,
      ...(refs.length === 0 ? {} : { refs }),
      routes: guarded.routes,
      ...(described.sensitivity === undefined
        ? {}
        : { sensitivity: described.sensitivity }),
    });
    return {
      draft,
      unsupported: described.unsupported ?? [],
      notes: [
        ...(guarded.downgraded
          ? ['Saved as a draft. Say "post" if it should post instead.']
          : []),
        ...(draft.agent._tag === "Connected" &&
        postsInSharedPlace(draft, directory.channels)
          ? [
              `${structure.agent ?? agentWord(draft.agent, directory.keys) ?? "The agent"} will ask first before it posts in a shared channel.`,
            ]
          : []),
      ],
    };
  });
