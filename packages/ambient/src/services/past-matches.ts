import { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  DEFAULT_SENSITIVITY,
  type TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { TriggerNotFound } from "@avazal/schema/ambient/triggers/errors";
import {
  MAX_PAST_MATCHES,
  PAST_MATCH_DAYS,
  type PastMatch,
  type PastMatchesQuery,
  type PastMatchLevels,
} from "@avazal/schema/ambient/triggers/past-match";
import {
  conditionsOf,
  type Trigger,
  TriggerConditions,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Equivalence,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  aboutOf,
  judgesAbout,
  matchesWhen,
  rulesOf,
  scoresOf,
  topicsOf,
} from "../domain/triggers/match";
import {
  type LabelledMessage,
  PastMatchStore,
} from "../repositories/past-match-store";
import { TriggerStore } from "../repositories/trigger-store";

export interface PastMatchesShape {
  readonly levels: (
    member: Member,
    query: PastMatchesQuery
  ) => Effect.Effect<PastMatchLevels, TriggerNotFound>;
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

const sameConditions = Schema.equivalence(TriggerConditions);
const sameTopics = Arr.getEquivalence(Equivalence.string);

const notFound = () =>
  new TriggerNotFound({
    message: "No trigger with that id is visible to you.",
  });

type Asked = Pick<PastMatchesQuery, "fitsPrompt" | "when">;

const judge =
  ({ when: conditions, fitsPrompt }: Asked, saved: Trigger | undefined) =>
  ({ label, answers, facts }: LabelledMessage) => {
    const when = rulesOf(conditions, fitsPrompt);
    const scores = scoresOf(
      label,
      answers,
      saved !== undefined &&
        sameTopics(aboutOf(saved), topicsOf(conditions)) &&
        saved.when.fitsPrompt === fitsPrompt
        ? saved.id
        : undefined
    );
    return {
      at: (sensitivity: TriggerSensitivity) =>
        matchesWhen(when, label, scores, facts, sensitivity),
      unscored:
        scores.about === undefined &&
        judgesAbout(conditions, fitsPrompt) &&
        matchesWhen(
          when,
          label,
          { ...scores, about: Probability.make(1) },
          facts,
          "relaxed"
        ),
    };
  };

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

    const savedOf = (member: Member, triggerId: TriggerId | undefined) =>
      triggerId === undefined
        ? Effect.succeed(undefined)
        : visible(member, triggerId);

    const since = Effect.map(
      Clock.currentTimeMillis,
      (now) => new Date(now - Duration.toMillis(Duration.days(PAST_MATCH_DAYS)))
    );

    const scanned = (
      member: Member,
      asked: Asked,
      saved: Trigger | undefined
    ) => {
      const judged = judge(asked, saved);
      return Effect.flatMap(since, (from) =>
        store.recent(member, { since: from, limit: scan, missesOf: saved?.id })
      ).pipe(
        Effect.map(Arr.map((message) => ({ message, ...judged(message) })))
      );
    };

    const list = Effect.fn("PastMatches.list")(function* (
      member: Member,
      { triggerId, ...query }: PastMatchesQuery
    ) {
      const saved = yield* savedOf(member, triggerId);
      const sensitivity =
        query.sensitivity ?? saved?.sensitivity ?? DEFAULT_SENSITIVITY;
      if (
        saved !== undefined &&
        saved.sensitivity === sensitivity &&
        saved.when.fitsPrompt === query.fitsPrompt &&
        sameConditions(conditionsOf(saved.when), query.when)
      ) {
        const recorded = yield* store.recent(member, {
          since: yield* since,
          limit: MAX_PAST_MATCHES,
          matchedBy: saved.id,
          missesOf: saved.id,
        });
        return recorded.map(({ match }) => match);
      }
      const judged = yield* scanned(member, query, saved);
      return judged
        .filter(({ at }) => at(sensitivity))
        .slice(0, MAX_PAST_MATCHES)
        .map(({ message }) => message.match);
    });

    const levels = Effect.fn("PastMatches.levels")(function* (
      member: Member,
      { triggerId, ...asked }: PastMatchesQuery
    ) {
      const judged = yield* scanned(
        member,
        asked,
        yield* savedOf(member, triggerId)
      );
      const count = (sensitivity: TriggerSensitivity) =>
        judged.filter(({ at }) => at(sensitivity)).length;
      return {
        strict: count("strict"),
        standard: count("standard"),
        relaxed: count("relaxed"),
        unscored: judged.filter(({ unscored }) => unscored).length,
      };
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
      levels,
      list,
      miss: (member, id, ref) =>
        miss(member, id, ref).pipe(Effect.annotateLogs({ triggerId: id })),
    });
  })
);
