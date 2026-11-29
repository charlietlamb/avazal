import { expect } from "bun:test";
import { TRIGGER_DESCRIBE_PATH } from "@avazal/schema/ambient/triggers/api";
import { it } from "@avazal/testing/effect-test";
import { Array as Arr, Effect, Option } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  authSession,
  draftModel,
  signUpAndOpen,
} from "../worker/worker-harness";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    yield* Option.match(opened, {
      onNone: () => Effect.dieMessage(`${email} has no organization`),
      onSome: Effect.succeed,
    });
    const call = yield* apiClient(session);
    return (text: string) =>
      call(TRIGGER_DESCRIBE_PATH, {
        method: "POST",
        body: JSON.stringify({ text }),
      });
  });

it.live(ApiHarness, 60_000)("trigger describe", (it) => {
  it.effect(
    "the describer's question comes back through the API, and a failed model asks to try again",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const describe = yield* signedUp("ada@trigger-describe.test");
        draftModel.scriptObject({
          _tag: "Object",
          value: {
            answer: {
              _tag: "Clarify",
              question: "Which channel should it watch?",
              choices: ["#support", "#bugs"],
            },
          },
        });
        const asked = yield* describe("tell me about bugs");
        expect(asked.status).toBe(200);
        expect(asked.body).toEqual({
          _tag: "Clarify",
          question: "Which channel should it watch?",
          choices: ["#support", "#bugs"],
        });
        expect(draftModel.objectRequests().map(({ task }) => task)).toEqual([
          "describe",
        ]);

        const failed = yield* describe("tell me about bugs");
        expect(failed.status).toBe(200);
        expect(failed.body).toMatchObject({ _tag: "Clarify" });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "DS-07: the 31st describe in a minute is a 429 for that member only",
    () =>
      Effect.gen(function* () {
        draftModel.reset();
        const busy = yield* signedUp("bo@trigger-describe.test");
        const calm = yield* signedUp("cy@trigger-describe.test");
        const statuses = yield* Effect.forEach(Arr.range(1, 30), () =>
          Effect.map(busy("a rule"), ({ status }) => status)
        );
        expect(new Set(statuses)).toEqual(new Set([200]));
        const refused = yield* busy("a rule");
        expect(refused.status).toBe(429);
        expect(refused.body).toMatchObject({ _tag: "RateLimited" });
        expect((yield* calm("a rule")).status).toBe(200);
      }).pipe(Effect.scoped)
  );
});
