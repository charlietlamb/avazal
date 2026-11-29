import { expect, test } from "bun:test";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { AppReplies } from "@avazal/chat-sync/services/surfaces/app-replies";
import { ChatWebhooksApi } from "@avazal/schema/api/chat/webhooks";
import { Transient } from "@avazal/schema/providers/errors";
import { HttpApi, HttpApiBuilder, HttpServer } from "@effect/platform";
import { Effect, Layer } from "effect";
import { ChatWebhooksApiLive } from "../src/routes/webhooks/slack";

const failingIngest = Layer.succeed(
  ChatIngest,
  ChatIngest.of({
    fetchReplies: () => Effect.void,
    followUps: () => Effect.void,
    processSealed: () => Effect.void,
    receive: () => Effect.fail(new Transient({ reason: "store down" })),
    verify: () => Effect.fail(new Transient({ reason: "store down" })),
  })
);

const status = async (path: string) => {
  const { handler, dispose } = HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(HttpApi.make("avazal").add(ChatWebhooksApi)).pipe(
        Layer.provide(ChatWebhooksApiLive),
        Layer.provide(failingIngest),
        Layer.provide(Layer.succeed(AppReplies, { seen: () => Effect.void }))
      ),
      HttpServer.layerContext
    )
  );
  const response = await handler(
    new Request(`http://localhost${path}`, { method: "POST", body: "{}" })
  );
  await dispose();
  return response.status;
};

test("a transient ingest failure asks Slack to retry with a 503", async () => {
  expect([
    await status("/webhooks/slack/events"),
    await status("/webhooks/slack/interactivity"),
  ]).toEqual([503, 503]);
});
