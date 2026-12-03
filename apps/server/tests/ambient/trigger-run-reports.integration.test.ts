import { expect } from "bun:test";
import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import {
  TRIGGER_SKIPS_PATH,
  TRIGGERS_PATH,
} from "@avazal/schema/ambient/triggers/api";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { ConfigProvider, Effect, Layer, Option, Schema } from "effect";
import { apiWithoutWorker } from "../api-client";
import { memberWithKey, scriptedKey } from "../fuzz/api-support";
import { openWorkspace } from "../worker/worker-harness";

const ScriptedApi = apiWithoutWorker().pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true }).pipe(
        ConfigProvider.orElse(ConfigProvider.fromEnv)
      )
    )
  )
);

const Started = Schema.Struct({ runId: Schema.String });
const Created = Schema.Struct({ id: TriggerId });
const Runs = Schema.Array(
  Schema.Struct({ id: Schema.String, cause: Schema.optional(Schema.String) })
);
const Skips = Schema.Array(
  Schema.Struct({ triggerId: Schema.String, reason: Schema.String })
);

const triggerBody = (connectionId: string) =>
  JSON.stringify({
    name: "Support bugs",
    scope: "personal",
    when: {
      sources: [
        {
          _tag: "Message",
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        },
      ],
    },
    agent: { _tag: "Connected", connectionId, targetId: "demo" },
    prompt: "Find the cause.",
  });

it.live(ScriptedApi, 120_000)("trigger run reports over the api", (it) => {
  it.effect(
    "run now, retry and skips are served, and the history says what started each run",
    () =>
      Effect.gen(function* () {
        const { call } = yield* memberWithKey("reports-api");
        const found = yield* openWorkspace("reports-api@fuzz.test");
        const owner = yield* Option.match(found, {
          onNone: () => Effect.dieMessage("no workspace"),
          onSome: Effect.succeed,
        });
        const key = yield* scriptedKey(owner);
        const created = yield* call(TRIGGERS_PATH, {
          method: "POST",
          body: triggerBody(key.id),
        });
        expect([created.status, created.body]).toEqual([
          201,
          expect.anything(),
        ]);
        const { id } = Schema.decodeUnknownSync(Created)(created.body);

        const ran = yield* call(`${TRIGGERS_PATH}/${id}/run`, {
          method: "POST",
        });
        expect(ran.status).toBe(200);
        const { runId } = Schema.decodeUnknownSync(Started)(ran.body);

        const retried = yield* call(`${TRIGGERS_PATH}/runs/${runId}/retry`, {
          method: "POST",
        });
        expect(retried.status).toBe(200);
        const again = Schema.decodeUnknownSync(Started)(retried.body);
        expect(again.runId).not.toBe(runId);

        const history = Schema.decodeUnknownSync(Runs)(
          (yield* call(`${TRIGGERS_PATH}/runs`)).body
        );
        expect(
          Object.fromEntries(history.map(({ id: run, cause }) => [run, cause]))
        ).toEqual({ [runId]: "manual", [again.runId]: "retry" });

        const missing = yield* call(
          `${TRIGGERS_PATH}/runs/arun_missing/retry`,
          { method: "POST" }
        );
        expect([missing.status, missing.body?._tag]).toEqual([
          404,
          "RunNotFound",
        ]);
        const forged = yield* call(`${TRIGGERS_PATH}/trg_forged/run`, {
          method: "POST",
        });
        expect([forged.status, forged.body?._tag]).toEqual([
          404,
          "TriggerNotFound",
        ]);

        expect((yield* call(TRIGGER_SKIPS_PATH)).body).toEqual([]);
        yield* Effect.flatMap(TriggerDispatch, (dispatch) =>
          dispatch.fire(id, {
            _tag: "Matched",
            conversationId: ConversationId.make("chcv_reports"),
            messageId: ExternalId.make("1.000100"),
          })
        );
        expect(
          Schema.decodeUnknownSync(Skips)(
            (yield* call(TRIGGER_SKIPS_PATH)).body
          )
        ).toEqual([{ triggerId: id, reason: "unreadable" }]);
      }).pipe(Effect.scoped)
  );
});
