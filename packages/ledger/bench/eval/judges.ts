import { JevMeter } from "@avazal/jev/jev-meter";
import { Clock, Effect, FiberRef, HashMap, Layer, Option, Ref } from "effect";
import {
  type JudgeDecision,
  type JudgeQuestion,
  LinkJudge,
  NoLinkJudge,
} from "../../src/links/judge/link-judge";
import { LinkJudgeLive } from "../../src/links/judge/link-judge-live";
import { goldDocs, overlaps } from "./corpus-view";
import { directoryLayer } from "./ingest";

export type JudgeKind = "none" | "oracle" | "jev";

interface Asked {
  readonly answer?: number;
  readonly kind: string;
  readonly name: string;
  readonly ref: string;
  readonly subject?: string;
  readonly title: string;
}

export interface JudgeCall {
  readonly candidates: readonly Asked[];
  readonly error?: string;
  readonly millis: number;
  readonly model?: string;
  readonly org: string;
  readonly root: string;
}

interface Card {
  readonly kind: string;
  readonly ref: string;
  readonly title: string;
}

interface PromptState {
  readonly candidates: Readonly<Record<string, Card>>;
}

const PRODUCER = /^[a-z]+:/u;
const PULL_PATH = /^[^/]+\/[^/]+\/pull\//u;
const ORG_PREFIX = "org_eval_";

const refOf = (subject: string) =>
  subject.replace(PRODUCER, "").replace(PULL_PATH, "#");

const byRef = Map.groupBy(
  [...goldDocs.values()],
  (doc) => `${doc.org}|${refOf(doc.subject)}`
);

const subjectOf = (org: string, card: Card) => {
  const found = byRef.get(`${org}|${card.ref}`) ?? [];
  const exact = found.find((doc) => card.title.startsWith(doc.title));
  return (exact ?? found[0])?.subject;
};

const storiesOf = (org: string, subject: string) =>
  goldDocs.get(`${org}|${subject}`)?.stories ?? new Set<string>();

const sameWork = (org: string, left: string, right: string) =>
  overlaps(storiesOf(org, left), storiesOf(org, right));

const annotations = Effect.map(
  FiberRef.get(FiberRef.currentLogAnnotations),
  (held) => ({
    org: String(Option.getOrElse(HashMap.get(held, "orgId"), () => "")).replace(
      ORG_PREFIX,
      ""
    ),
    root: String(Option.getOrElse(HashMap.get(held, "root"), () => "")),
  })
);

type Decide = (
  state: unknown,
  questions: readonly JudgeQuestion[]
) => Effect.Effect<JudgeDecision, never>;

const oracleDecide: Decide = (state) =>
  Effect.map(annotations, ({ org, root }) => ({
    model: "oracle",
    answers: Object.fromEntries(
      Object.entries((state as PromptState).candidates).map(([name, card]) => {
        const subject = subjectOf(org, card);
        return [
          name,
          subject !== undefined && sameWork(org, root, subject) ? 0.99 : 0.01,
        ];
      })
    ),
  }));

const OracleJudge = Layer.succeed(
  LinkJudge,
  Option.some({ model: "oracle", decide: oracleDecide })
);

const Unmetered = Layer.succeed(JevMeter, {
  reserve: (charge) => Effect.succeed({ ...charge, at: 0 }),
  settle: () => Effect.void,
});

const baseJudge = (kind: JudgeKind) => {
  if (kind === "oracle") {
    return OracleJudge;
  }
  return kind === "jev"
    ? LinkJudgeLive.pipe(Layer.provide(Unmetered))
    : NoLinkJudge;
};

const recordedCall = (
  state: unknown,
  started: number,
  outcome: {
    answers?: Readonly<Record<string, number>>;
    error?: string;
    model?: string;
  }
) =>
  Effect.gen(function* () {
    const { org, root } = yield* annotations;
    const ended = yield* Clock.currentTimeMillis;
    const cards = (state as PromptState).candidates;
    return {
      org,
      root,
      millis: ended - started,
      ...(outcome.model ? { model: outcome.model } : {}),
      ...(outcome.error ? { error: outcome.error } : {}),
      candidates: Object.entries(cards).map(([name, card]) => {
        const subject = subjectOf(org, card);
        const answer = outcome.answers?.[name];
        return {
          name,
          ref: card.ref,
          title: card.title,
          kind: card.kind,
          ...(subject === undefined ? {} : { subject }),
          ...(answer === undefined ? {} : { answer }),
        };
      }),
    } satisfies JudgeCall;
  });

const recording = (log: Ref.Ref<JudgeCall[]>) =>
  Layer.effect(
    LinkJudge,
    Effect.map(LinkJudge, (inner) =>
      Option.map(inner, (judge) => ({
        model: judge.model,
        decide: (
          state: unknown,
          questions: readonly JudgeQuestion[],
          orgId: string
        ) =>
          Effect.gen(function* () {
            const started = yield* Clock.currentTimeMillis;
            const result = yield* Effect.either(
              judge.decide(state, questions, orgId)
            );
            const call = yield* recordedCall(
              state,
              started,
              result._tag === "Right"
                ? { answers: result.right.answers, model: result.right.model }
                : {
                    error:
                      "reason" in result.left
                        ? result.left.reason
                        : result.left._tag,
                  }
            );
            yield* Ref.update(log, (calls) => [...calls, call]);
            return yield* result;
          }),
      }))
    )
  );

export const judgeLayer = (
  kind: JudgeKind,
  people: "linked" | "unlinked",
  log: Ref.Ref<JudgeCall[]>
) =>
  Layer.merge(
    recording(log).pipe(Layer.provide(baseJudge(kind))),
    directoryLayer(people)
  );
