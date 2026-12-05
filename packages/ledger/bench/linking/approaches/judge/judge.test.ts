import { expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { FakeJudgeLive } from "../../../../src/links/fake-judge";
import {
  type JudgeQuestion,
  LinkJudge,
  type LinkJudgeShape,
} from "../../../../src/links/judge";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfView } from "../../arena/as-of-view";
import { memoEmbedder } from "../../arena/embedder";
import approach, { exactJudge, workJudge } from "./index";
import { collectDecisions } from "./judge-approach";
import { judgeGroupShape } from "./judge-shape";
import { variants } from "./packed-questions";
import { shortlist } from "./shortlist";

const focal: LinkInput = {
  id: "evt_00000000000000000000000003",
  seq: 3,
  organizationId: "judge-test",
  occurredAt: "2026-01-01T12:00:00Z",
  actor: "slack:user:tester",
  subject: "slack:T1/C1/1767268800.000000",
  type: "slack.message.posted",
  title: "Slack message",
  text: "The retry policy in acme/api#12 handles dropped connections.",
  data: { ts: "1767268800.000000" },
};
const pull: LinkInput = {
  id: "evt_00000000000000000000000001",
  seq: 1,
  organizationId: focal.organizationId,
  occurredAt: "2026-01-01T10:00:00Z",
  actor: "github:user:tester",
  subject: "github:acme/api/pull/12",
  type: "github.pull_request.opened",
  title: "Retry dropped connections",
};
const view = {
  events: [
    pull,
    {
      ...pull,
      id: "evt_00000000000000000000000002",
      seq: 2,
      subject: "github:acme/api/pull/13",
      organizationId: "other-org",
    },
    focal,
    {
      ...pull,
      id: "evt_00000000000000000000000004",
      seq: 4,
      subject: "github:acme/api/pull/14",
      occurredAt: "2026-01-01T13:00:00Z",
    },
  ],
  members: [],
};
const groups = await Effect.runPromise(shortlist(focal, view));
const group = groups.find(({ candidates }) => candidates.length > 0);
if (!group) {
  throw new Error("missing dev shortlist");
}

const mock = (
  answer: (q: JudgeQuestion) => Record<string, number>
): LinkJudgeShape => ({
  model: "test",
  decide: (_, questions) =>
    Effect.succeed({
      answers: Object.assign({}, ...questions.map(answer)),
      costUsd: 0,
      model: "test",
      ms: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
    }),
});

test("variants wire against the fake service and never admit later or foreign targets", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const jev = yield* LinkJudge;
      for (const variant of variants) {
        const decisions = yield* collectDecisions(focal, view, jev, variant);
        expect(decisions.length).toBeGreaterThan(0);
        for (const { target } of decisions) {
          expect(
            view.events.some(
              (event) =>
                event.subject === target &&
                event.organizationId === focal.organizationId &&
                Date.parse(event.occurredAt) < Date.parse(focal.occurredAt)
            )
          ).toBe(true);
        }
      }
    }).pipe(Effect.provide(FakeJudgeLive))
  );
});

test("none wins, and a companion Noul cannot rescue the non-winning options", async () => {
  const jev = mock((q) =>
    q.type === "choice"
      ? Object.fromEntries(
          Object.keys(q.criteria).map((key) => [
            `${q.name}/${key}`,
            key === "none" ? 0.95 : 0.05 / group.candidates.length,
          ])
        )
      : { [q.name]: 0.99 }
  );
  const rows = await Effect.runPromise(judgeGroupShape(group, jev, "listwise"));
  expect(rows.length).toBe(group.candidates.length * 2);
  expect(rows.every(({ eligible }) => !eligible)).toBe(true);
});

test("a weak companion caps a confident Choice instead of treating it as a link", async () => {
  const jev = mock((q) =>
    q.type === "choice"
      ? Object.fromEntries(
          Object.keys(q.criteria).map((key, i) => [
            `${q.name}/${key}`,
            i === 0 ? 0.95 : 0.05 / group.candidates.length,
          ])
        )
      : { [q.name]: 0.15 }
  );
  const rows = await Effect.runPromise(judgeGroupShape(group, jev, "listwise"));
  expect(
    rows.filter(({ confidence }) => confidence === 0.15).length
  ).toBeGreaterThan(0);
  expect(rows.every(({ eligible }) => !eligible)).toBe(true);
});

test("ensemble changes the state rather than resampling and fails on missing answers", async () => {
  const cards = new Set<string>();
  const control = mock((q) => ({ [q.name]: 0.2 }));
  const result = await Effect.runPromise(
    Effect.either(
      judgeGroupShape(
        group,
        {
          ...control,
          decide: (state, questions) => {
            cards.add(JSON.stringify(state));
            return control.decide(
              state,
              cards.size === 3 ? questions.slice(1) : questions
            );
          },
        },
        "ensemble"
      )
    )
  );
  expect(cards.size).toBe(3);
  expect(result._tag).toBe("Left");
});

test("the arena export emits at most one raw work winner and strips internal metadata", async () => {
  let rank = 0;
  const decisions = await Effect.runPromise(
    approach
      .decide(
        focal,
        asOfView(view.events, view.members, focal),
        mock((q) => ({ [q.name]: 1 / ++rank }))
      )
      .pipe(
        Effect.provide(memoEmbedder),
        Effect.withConfigProvider(ConfigProvider.fromMap(new Map()))
      )
  );
  expect(decisions.filter(({ level }) => level === "work")).toHaveLength(1);
  expect(decisions.every((decision) => !("meta" in decision))).toBe(true);
});

test("self-consistency keeps five distinct cache keys per repeat and averages all votes", async () => {
  const states = new Set<string>();
  const instructions = new Set<string>();
  const rows = await Effect.runPromise(
    judgeGroupShape(
      group,
      {
        model: "test",
        decide: (state, questions) => {
          states.add(JSON.stringify(state));
          instructions.add(JSON.stringify(questions));
          return mock((q) => ({ [q.name]: states.size / 10 })).decide(
            state,
            questions
          );
        },
      },
      "self-consistency",
      [],
      1
    )
  );
  expect(states.size).toBe(5);
  expect(instructions.size).toBe(1);
  expect(
    rows.every(({ confidence }) => Math.abs(confidence - 0.3) < 1e-10)
  ).toBe(true);
});

test("prompt ensemble changes both question wording and evidence view", async () => {
  const cards = new Set<string>();
  const instructions = new Set<string>();
  const stub = mock((q) => ({ [q.name]: 0.5 }));
  await Effect.runPromise(
    judgeGroupShape(
      group,
      {
        ...stub,
        decide: (state, questions) => {
          cards.add(JSON.stringify(state));
          instructions.add(JSON.stringify(questions));
          return stub.decide(state, questions);
        },
      },
      "prompt-ensemble"
    )
  );
  expect(cards.size).toBe(3);
  expect(instructions.size).toBe(3);
});

test("integration judges pin the measured evidence shape and emit only their level", async () => {
  const arenaView = asOfView(view.events, view.members, focal);
  for (const [judge, variant, level] of [
    [workJudge, "pair-rich", "work"],
    [exactJudge, "pair-balanced", "exact"],
  ] as const) {
    let rank = 0;
    const states: unknown[] = [];
    const control = mock((q) => ({ [q.name]: 1 / ++rank }));
    const jev: LinkJudgeShape = {
      ...control,
      decide: (state, questions) => {
        states.push(state);
        return control.decide(state, questions);
      },
    };
    const output = await Effect.runPromise(
      judge
        .decide(focal, arenaView, jev)
        .pipe(
          Effect.provide(memoEmbedder),
          Effect.withConfigProvider(
            ConfigProvider.fromMap(new Map([["JUDGE_VARIANT", "listwise"]]))
          )
        )
    );
    const exportedStates = states.splice(0);
    rank = 0;
    await Effect.runPromise(
      collectDecisions(focal, arenaView, jev, variant).pipe(
        Effect.provide(memoEmbedder)
      )
    );
    expect(exportedStates).toEqual(states);
    expect(output.length).toBeGreaterThan(0);
    expect(output.every((decision) => decision.level === level)).toBe(true);
  }
});
