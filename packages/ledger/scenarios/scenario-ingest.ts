import { createHash, createHmac, randomUUID } from "node:crypto";
import { Clock, Config, Effect, Redacted, Schema } from "effect";
import { WriteResult } from "../src/read";
import type { Delivery } from "./corpus/scenario";
import type { ScenarioHttp } from "./scenario-http";

const secretPrefix = /^whsec_/u;
const decode = Schema.decodeUnknown(WriteResult);

export const makeScenarioIngest = (http: ScenarioHttp) =>
  Effect.gen(function* () {
    const secret = yield* Config.redacted("LEDGER_SCENARIO_SIGNING_KEY");
    const key = Buffer.from(
      Redacted.value(secret).replace(secretPrefix, ""),
      "base64"
    );
    return (step: Delivery, run: string) =>
      Effect.gen(function* () {
        const { idempotencyKey, data, type, ...fields } = step.input;
        const id = createHash("sha256")
          .update(JSON.stringify([run, idempotencyKey]))
          .digest("hex");
        const sourceId = `src_scenario_${step.source}`;
        if (!step.webhook) {
          return yield* http.operations.log({
            payload: {
              sourceId,
              events: [{ ...step.input, idempotencyKey: id }],
            },
          });
        }

        const body = JSON.stringify({
          type,
          data: { ...fields, id, metadata: data },
        });
        const timestamp = Math.floor((yield* Clock.currentTimeMillis) / 1000);
        const messageId = randomUUID();
        const signature = createHmac("sha256", key)
          .update(`${messageId}.${timestamp}.${body}`)
          .digest("base64");
        const response = yield* Effect.tryPromise(() =>
          fetch(`${http.baseUrl}/webhooks/in/${sourceId}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "webhook-id": messageId,
              "webhook-timestamp": String(timestamp),
              "webhook-signature": `v1,${signature}`,
            },
            body,
          })
        );
        if (response.status !== 202) {
          return yield* Effect.fail(
            new Error(
              `Signed ${step.source} webhook rejected with HTTP ${response.status}`
            )
          );
        }
        return yield* Effect.tryPromise(() => response.json()).pipe(
          Effect.flatMap(decode)
        );
      }).pipe(Effect.withSpan("ScenarioIngest.deliver"));
  });
