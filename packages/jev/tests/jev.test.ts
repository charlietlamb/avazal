import { describe, expect, test } from "bun:test";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import {
  ConfigProvider,
  Effect,
  Either,
  Layer,
  Logger,
  Redacted,
} from "effect";
import { Jev, jevCostUsd } from "../src/jev";
import { keyIdOf } from "../src/jev-key";
import { DEFAULT_JEV_MODEL, JevLive } from "../src/jev-live";
import { makeJevMemory } from "../src/jev-memory";
import type { JevAnswers } from "../src/jev-reply";
import { Probability } from "../src/probability";
import { Question } from "../src/question";

const PREFIXED_ID = /^ts_l… sha256:[0-9a-f]{12}$/;
const FINGERPRINT_ONLY = /^sha256:[0-9a-f]{12}$/;

const fromPerson = Question.noul({
  instructions: "Did a person write `email`?",
  criteria: { true: "A person wrote it.", false: "A system sent it." },
});

const needsReply = Question.noul({
  instructions: "Does `email` need a reply?",
  criteria: { true: "It asks something.", false: "It asks nothing." },
});

interface Captured {
  readonly authorization: string | undefined;
  readonly body: unknown;
  readonly method: string;
  readonly url: string;
}

const stubJev = (responses: readonly (() => Response)[]) => {
  const captured: Captured[] = [];
  let index = 0;
  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      const body =
        request.body._tag === "Uint8Array"
          ? JSON.parse(new TextDecoder().decode(request.body.body))
          : undefined;
      captured.push({
        url: request.url,
        method: request.method,
        authorization: request.headers.authorization,
        body,
      });
      const respond = responses[Math.min(index, responses.length - 1)];
      index += 1;
      return HttpClientResponse.fromWeb(request, (respond as () => Response)());
    })
  );
  const layer = JevLive.pipe(
    Layer.provide(Layer.succeed(HttpClient.HttpClient, client)),
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(new Map([["TYPESAFE_API_KEY", "sk-test"]]))
      )
    )
  );
  return { layer, captured };
};

const answeredBody = {
  model: DEFAULT_JEV_MODEL,
  answers: {
    from_person: { type: "noul", noul: 0.91 },
    needs_reply: { type: "noul", noul: 0.12 },
  },
  usage: { input_tokens: 1000, output_tokens: 20 },
};

const answered = () => Response.json(answeredBody);

const decide = (layer: Layer.Layer<Jev, unknown>) =>
  Effect.runPromise(
    Effect.flatMap(Jev, (jev) =>
      jev.ask(
        { from_person: fromPerson, needs_reply: needsReply },
        { email: { subject: "Hi" } }
      )
    ).pipe(Effect.either, Effect.provide(layer))
  );

describe("JevLive", () => {
  test("posts model, state, and questions with the bearer key", async () => {
    const { layer, captured } = stubJev([answered]);

    const result = await decide(layer);

    expect(result).toEqual(
      Either.right({
        model: DEFAULT_JEV_MODEL,
        answers: {
          from_person: Probability.make(0.91),
          needs_reply: Probability.make(0.12),
        },
        usage: { input_tokens: 1000, output_tokens: 20 },
      })
    );
    expect(captured).toEqual([
      {
        url: "https://api.typesafe.ai/v1/systemone",
        method: "POST",
        authorization: "Bearer sk-test",
        body: {
          model: DEFAULT_JEV_MODEL,
          state: { email: { subject: "Hi" } },
          questions: {
            from_person: fromPerson.wire,
            needs_reply: needsReply.wire,
          },
        },
      },
    ]);
  });

  test("retries 429 and 529 then succeeds", async () => {
    const { layer, captured } = stubJev([
      () => new Response("{}", { status: 429 }),
      () => new Response("{}", { status: 529 }),
      answered,
    ]);

    const result = await decide(layer);

    expect(Either.isRight(result)).toBe(true);
    expect(captured.length).toBe(3);
  });

  test("gives up on overload after the capped retries", async () => {
    const { layer, captured } = stubJev([
      () => new Response("{}", { status: 429 }),
    ]);

    const result = await decide(layer);

    expect(Either.isLeft(result) && result.left.reason).toBe(
      "jev overloaded 429"
    );
    expect(captured.length).toBe(5);
  });

  test("fails without retrying on other errors and undecodable answers", async () => {
    const failing = stubJev([() => new Response("{}", { status: 500 })]);
    const malformed = stubJev([
      () =>
        Response.json({
          model: DEFAULT_JEV_MODEL,
          answers: { from_person: { type: "noul", noul: 3 } },
          usage: { input_tokens: 1, output_tokens: 0 },
        }),
    ]);

    const failed = await decide(failing.layer);
    const undecodable = await decide(malformed.layer);

    expect(Either.isLeft(failed) && failed.left.reason).toBe("jev 500");
    expect(failing.captured.length).toBe(1);
    expect(Either.isLeft(undecodable) && undecodable.left.reason).toBe(
      "jev answer undecodable"
    );
  });

  test("logs the key identifier once and each call's status, request id and usage", async () => {
    const { layer } = stubJev([
      () =>
        new Response(JSON.stringify(answeredBody), {
          headers: { "x-typesafe-request-id": "req-1" },
        }),
    ]);
    const logs: [unknown, Record<string, unknown>][] = [];
    const logger = Logger.make(({ message, annotations }) => {
      logs.push([message, Object.fromEntries(annotations)]);
    });

    await Effect.runPromise(
      Effect.flatMap(Jev, (jev) =>
        jev.ask({ from_person: fromPerson }, { email: {} })
      ).pipe(
        Effect.provide(layer),
        Effect.provide(Logger.replace(Logger.defaultLogger, logger))
      )
    );

    expect(logs).toEqual([
      [
        ["jev ready"],
        {
          key: keyIdOf(Redacted.make("sk-test")),
          model: DEFAULT_JEV_MODEL,
          url: "https://api.typesafe.ai/v1/systemone",
        },
      ],
      [
        ["jev call"],
        expect.objectContaining({
          outcome: "ok",
          "x-typesafe-request-id": "req-1",
          model: DEFAULT_JEV_MODEL,
          input_tokens: 1000,
          output_tokens: 20,
          questions: "from_person",
        }),
      ],
    ]);
  });

  test("identifies a key by its public prefix and a fingerprint only", () => {
    const key = "ts_live_0123456789abcdefghijWXYZ";
    const id = keyIdOf(Redacted.make(key));

    expect(id).toMatch(PREFIXED_ID);
    expect(id).not.toContain("WXYZ");
    expect(keyIdOf(Redacted.make("sk-test"))).toMatch(FINGERPRINT_ONLY);
  });

  test("prices input tokens at $0.042 per million", () => {
    expect(jevCostUsd({ input_tokens: 1_000_000, output_tokens: 500 })).toBe(
      0.042
    );
    expect(jevCostUsd({ input_tokens: 1500, output_tokens: 0 })).toBeCloseTo(
      0.000_063,
      9
    );
  });

  test("fails with a timeout when jev does not answer in time", async () => {
    const hung = HttpClient.make(() => Effect.never);
    const layer = JevLive.pipe(
      Layer.provide(Layer.succeed(HttpClient.HttpClient, hung)),
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromMap(
            new Map([
              ["TYPESAFE_API_KEY", "sk-test"],
              ["JEV_TIMEOUT", "50 millis"],
            ])
          )
        )
      )
    );

    const result = await decide(layer);

    expect(Either.isLeft(result) && result.left.reason).toBe("jev timeout");
  });
});

describe("makeJevMemory", () => {
  const kind = Question.choice({
    instructions: "What kind?",
    criteria: { bug: "Broken", question: "Asks", other: "Else" },
  });

  const ask = (answers: JevAnswers) =>
    Effect.runPromise(
      Effect.flatMap(Jev, (jev) =>
        jev.ask({ kind, from_person: fromPerson }, {})
      ).pipe(Effect.provide(makeJevMemory(answers).layer))
    );

  test("answers choice questions with the most likely option", async () => {
    const { answers } = await ask(() => ({
      kind: { question: 0.7, bug: 0.2 },
    }));
    expect(answers.kind.choice).toBe("question");
    expect(answers.kind.probabilities.other).toBe(Probability.make(0));
  });

  test("answers what it was not told with no and the last option", async () => {
    const { answers } = await ask(() => ({}));
    expect(answers.from_person).toBe(Probability.make(0));
    expect(answers.kind.choice).toBe("other");
  });
});
