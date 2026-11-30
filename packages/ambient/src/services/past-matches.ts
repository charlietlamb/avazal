import type { MessageRef } from "@avazal/schema/ambient/classification";
import { TriggerNotFound } from "@avazal/schema/ambient/triggers/errors";
import {
  MAX_PAST_MATCHES,
  PAST_MATCH_DAYS,
  type PastMatch,
  type PastMatchesQuery,
} from "@avazal/schema/ambient/triggers/past-match";
import {
  MessageWhen,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { matchesWhen } from "../domain/triggers/match";
import { PastMatchStore } from "../repositories/past-match-store";
import { TriggerStore } from "../repositories/trigger-store";

export interface PastMatchesShape {
  readonly list: (
    member: Member,
    query: PastMatchesQuery
  ) => Effect.Effect<readonly PastMatch[], TriggerNotFound>;
  readonly miss: (
    member: Member,
    id: TriggerId,
    ref: MessageRef
  ) => Effect.Effect<void, TriggerNotFound>;
}

export class PastMatches extends Context.Tag("@avazal/ambient/PastMatches")<
  PastMatches,
  PastMatchesShape
>() {}

const DraftScan = Config.integer("TRIGGER_DRAFT_SCAN").pipe(
  Config.withDefault(500)
);

const sameWhen = Schema.equivalence(TriggerWhen);

const notFound = () =>
  new TriggerNotFound({
    message: "No trigger with that id is visible to you.",
  });

export const PastMatchesLive = Layer.effect(
  PastMatches,
  Effect.gen(function* () {
    const triggers = yield* TriggerStore;
    const store = yield* PastMatchStore;
    const scan = yield* DraftScan;

    const visible = (member: Member, id: TriggerId) =>
      Effect.flatMap(
        triggers.visible(member, id),
        Option.match({
          onNone: () => Effect.fail(notFound()),
          onSome: Effect.succeed,
        })
      );

    const list = Effect.fn("PastMatches.list")(function* (
      member: Member,
      { triggerId, when }: PastMatchesQuery
    ) {
      const saved =
        triggerId === undefined ? undefined : yield* visible(member, triggerId);
      const since = new Date(
        (yield* Clock.currentTimeMillis) -
          Duration.toMillis(Duration.days(PAST_MATCH_DAYS))
      );
      if (
        saved !== undefined &&
        sameWhen(saved.when, MessageWhen.make({ conditions: when }))
      ) {
        const recorded = yield* store.recent(member, {
          since,
          limit: MAX_PAST_MATCHES,
          matchedBy: saved.id,
          missesOf: saved.id,
        });
        return recorded.map(({ match }) => match);
      }
      const labelled = yield* store.recent(member, {
        since,
        limit: scan,
        missesOf: saved?.id,
      });
      return labelled
        .filter(({ facts, label }) => matchesWhen(when, label, [], facts))
        .slice(0, MAX_PAST_MATCHES)
        .map(({ match }) => match);
    });

    const miss = Effect.fn("PastMatches.miss")(function* (
      member: Member,
      id: TriggerId,
      ref: MessageRef
    ) {
      yield* visible(member, id);
      yield* store.miss(member, id, ref);
    });

    return PastMatches.of({
      list,
      miss: (member, id, ref) =>
        miss(member, id, ref).pipe(Effect.annotateLogs({ triggerId: id })),
    });
  })
);
