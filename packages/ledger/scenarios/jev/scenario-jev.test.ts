import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import { ConfigProvider, Context, Data, Effect } from "effect";
import { Question } from "../../../ai/src/domain/questions";
import { scenarioLinkJudgeLayer } from "./link-judge";
import { makeJevMeter } from "./meter";
import { SCENARIO_JEV_MODEL } from "./pricing";
import { makeScenarioJev } from "./scenario-jev";

const questions = {
  same: Question.noul({
    instructions: "Do both records refer to the exact same work?",
    criteria: { true: "Same work", false: "Different or uncertain" },
  }),
};
const state = { source: "Synthetic source", target: "Synthetic target" };

const withStub = (respond: () => Response) => {
  const requests: { input: Parameters<typeof fetch>[0]; init?: RequestInit }[] =
    [];
  const fetchStub: typeof fetch = Object.assign(
    (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      requests.push({ input, init });
      return Promise.resolve(respond());
    },
    { preconnect: () => undefined }
  );
  const config = ConfigProvider.fromMap(
    new Map([
      ["TYPESAFE_API_KEY", "test-key"],
      ["JEV_MODEL", "unapproved-model"],
      ["TYPESAFE_API_URL", "https://wrong.invalid/"],
    ])
  );
  const run = <A, E>(program: Effect.Effect<A, E>) =>
    Effect.runPromise(
      program.pipe(
        Effect.withConfigProvider(config),
        Effect.provideService(FetchHttpClient.Fetch, fetchStub)
      )
    );
  return { requests, run };
};

test("pins one metered TypeSafe POST and preserves typed answers and usage", async () => {
  const { requests, run } = withStub(() =>
    Response.json({
      answers: { same: { type: "noul", noul: 0.85 } },
      model: SCENARIO_JEV_MODEL,
      usage: { input_tokens: 100, output_tokens: 7 },
    })
  );
  await run(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ maxCalls: 1, maxUsd: 1 });
      const jev = yield* makeScenarioJev(meter, "org-fixture");
      const decision = yield* jev.decide("pair", state, questions);
      const { answers, ...telemetry } = decision;
      expect(Number(answers.same)).toBe(0.85);
      expect(telemetry).toEqual({
        model: SCENARIO_JEV_MODEL,
        usage: { inputTokens: 100, outputTokens: 7 },
        costUsd: 0.000_004_2,
        ms: expect.any(Number),
      });
      const replayed = yield* jev.decide("inference", { ...state }, questions);
      expect(replayed).toEqual({
        answers,
        model: SCENARIO_JEV_MODEL,
        usage: { inputTokens: 0, outputTokens: 0 },
        costUsd: 0,
        ms: 0,
      });
      const denied = yield* Effect.flip(
        jev.decide(
          "inference",
          { ...state, target: "Different payload" },
          questions
        )
      );
      expect(denied.reason).toBe("call-limit");
      const changedQuestion = yield* Effect.flip(
        jev.decide("pair", state, {
          same: Question.noul({
            criteria: { true: "Same author", false: "Different author" },
            instructions: "Do the records have the same author?",
          }),
        })
      );
      expect(changedQuestion.reason).toBe("call-limit");
      expect(yield* meter.snapshot).toMatchObject({
        calls: 1,
        replayHits: 1,
        inputTokens: 100,
        outputTokens: 7,
        attempts: [{ stage: "pair", questions: 1 }],
      });
    })
  );
  expect(requests).toHaveLength(1);
  const request = requests[0];
  expect(String(request.input)).toBe("https://api.typesafe.ai/v1/systemone");
  expect(request.init).toMatchObject({ method: "POST", redirect: "error" });
  const headers = new Headers(request.init?.headers);
  expect(headers.get("authorization")).toBe("Bearer test-key");
  expect(headers.has("TypeSafe-Danger-Zone-Long-Context")).toBe(false);
  expect(headers.has("TypeSafe-Danger-Zone-Images")).toBe(false);
  expect(await new Response(request.init?.body).json()).toEqual({
    model: SCENARIO_JEV_MODEL,
    state,
    questions: { same: questions.same.wire },
  });
});

test.each([
  429, 529,
])("never retries a provider overload (%i)", async (status) => {
  const { requests, run } = withStub(() => new Response(null, { status }));
  await run(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ maxCalls: 150, maxUsd: 1 });
      const jev = yield* makeScenarioJev(meter, "org-fixture");
      const error = yield* Effect.flip(jev.decide("pair", state, questions));
      expect(error.reason).toBe(`jev overloaded ${status}`);
      const denied = yield* Effect.flip(
        jev.decide("inference", state, questions)
      );
      expect(denied.reason).toBe("unmetered-attempt");
      expect(yield* meter.snapshot).toMatchObject({
        calls: 1,
        unmeteredCalls: 1,
      });
    })
  );
  expect(requests).toHaveLength(1);
});

class TestJudgeError extends Data.TaggedError("TestJudgeError")<{
  readonly reason: string;
}> {}

type TestJudgeBindings = Parameters<
  typeof scenarioLinkJudgeLayer<"test-link-judge", TestJudgeError>
>[1];
const TestLinkJudge = Context.GenericTag<
  "test-link-judge",
  Context.Tag.Service<TestJudgeBindings["LinkJudge"]>
>("test-link-judge");

test("shares successful answers across acquisitions but not across orgs", async () => {
  const { requests, run } = withStub(() =>
    Response.json({
      answers: { candidate_1: { type: "noul", noul: 0.85 } },
      model: SCENARIO_JEV_MODEL,
      usage: { input_tokens: 100, output_tokens: 7 },
    })
  );
  await run(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ maxCalls: 1, maxUsd: 1 });
      const layer = (orgId: string) =>
        scenarioLinkJudgeLayer(
          meter,
          {
            JudgeError: TestJudgeError,
            LinkJudge: TestLinkJudge,
          },
          orgId
        );
      const ask = Effect.flatMap(TestLinkJudge, (judge) =>
        judge.decide(state, [
          {
            name: "candidate_1",
            instructions: "Same?",
            criteria: { true: "Yes", false: "No" },
          },
        ])
      );
      expect(
        (yield* ask.pipe(Effect.provide(layer("org-a")))).answers.candidate_1
      ).toBe(0.85);
      expect(yield* ask.pipe(Effect.provide(layer("org-a")))).toMatchObject({
        answers: { candidate_1: 0.85 },
        usage: { inputTokens: 0, outputTokens: 0 },
      });
      const error = yield* Effect.flip(
        ask.pipe(Effect.provide(layer("org-b")))
      );
      expect(error).toBeInstanceOf(TestJudgeError);
      expect(error).toMatchObject({ reason: "call-limit" });
      expect((yield* meter.snapshot).attempts[0]?.stage).toBe("identity");
    })
  );
  expect(requests).toHaveLength(1);
});
