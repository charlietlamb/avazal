import type {
  Described,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import type { PromptRef } from "@avazal/schema/ambient/triggers/prompt";
import {
  FITS_PROMPT,
  nameFrom,
  type ReportRoute,
  TriggerDraft,
  type TriggerScope,
  type TriggerWhen,
  watchingUpdates,
} from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Either, type Option, ParseResult, Schema } from "effect";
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

const NOTHING_TO_WATCH = clarify(
  "What should it watch? For example a channel, a person, or a list."
);

const whenOf = (
  when: DescribedWhen,
  directory: Directory,
  routes: readonly ReportRoute[]
): Resolution<TriggerWhen> =>
  when.kind === "schedule"
    ? scheduleWhen(when, directory)
    : Either.flatMap(messageConditions(when, directory), (stated) => {
        const conditions = watchingUpdates(
          when.every === true ? stated : [...stated, FITS_PROMPT],
          routes
        );
        return Arr.isNonEmptyReadonlyArray(conditions)
          ? Either.right<TriggerWhen>({ _tag: "Message", conditions })
          : Either.left(NOTHING_TO_WATCH);
      });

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
    const described = anchored(structure, refs);
    const agent = yield* resolveAgent(
      described.agent,
      scope === "team"
        ? directory.keys.filter(({ shared }) => shared)
        : directory.keys
    );
    const routes = yield* resolveRoutes(described.routes, directory);
    const when = yield* whenOf(described.when, directory, routes);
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
