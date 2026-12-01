import type {
  Described,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import {
  type ReportRoute,
  TriggerDraft,
  type TriggerScope,
  type TriggerWhen,
  watchingUpdates,
} from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Either, Option, ParseResult, Schema } from "effect";
import type { Directory } from "./directory";
import { clarify, type Resolution } from "./pick-named";
import { resolveAgent } from "./resolve-agent";
import { messageConditions } from "./resolve-conditions";
import { resolveRoutes } from "./resolve-routes";
import { scheduleWhen } from "./resolve-schedule";
import { guardPosts, postsInSharedPlace } from "./route-checks";

const MAX_NAME = 60;

export interface ResolveContext {
  readonly current: Option.Option<TriggerDraft>;
  readonly directory: Directory;
  readonly text: string;
}

export interface Resolved {
  readonly draft: TriggerDraft;
  readonly notes: readonly string[];
}

const NOTHING_TO_WATCH = clarify(
  "What should set it off? For example a bug, a message from a customer, or a channel."
);

const whenOf = (
  when: DescribedWhen,
  directory: Directory,
  routes: readonly ReportRoute[]
): Resolution<TriggerWhen> =>
  when.kind === "schedule"
    ? scheduleWhen(when, directory)
    : Either.flatMap(messageConditions(when, directory), (stated) => {
        const conditions = watchingUpdates(stated, routes);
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
  described: Described,
  { current, directory, text }: ResolveContext
): Resolution<Resolved> =>
  Either.gen(function* () {
    const agent = yield* resolveAgent(described.agent, directory.keys);
    const routes = yield* resolveRoutes(described.routes, directory);
    const when = yield* whenOf(described.when, directory, routes);
    const guarded = guardPosts(text, current, routes);
    const draft = yield* validated({
      name: described.name.slice(0, MAX_NAME),
      scope: Option.match(current, {
        onNone: (): TriggerScope => "personal",
        onSome: ({ scope }) => scope,
      }),
      when,
      agent,
      prompt: described.prompt,
      routes: guarded.routes,
    });
    return {
      draft,
      notes: [
        ...(guarded.downgraded
          ? ['Saved as a draft. Say "post" if it should post instead.']
          : []),
        ...(draft.agent._tag === "Connected" &&
        postsInSharedPlace(draft, directory.channels)
          ? [
              `${described.agent ?? "The agent"} will ask first before it posts in a shared channel.`,
            ]
          : []),
      ],
    };
  });
