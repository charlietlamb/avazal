import { expect, test } from "bun:test";
import { Membership } from "@avazal/auth/membership/membership";
import { SlackActors } from "@avazal/chat/repositories/accounts/slack-actors";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { ChatWebhooksApi } from "@avazal/schema/api/chat/webhooks";
import { Transient } from "@avazal/schema/providers/errors";
import { HttpApi, HttpApiBuilder, HttpServer } from "@effect/platform";
import { Effect, Layer } from "effect";
import { AssistantIntents } from "../src/assistant/assistant-intents";
import { SlackInteractionsLive } from "../src/assistant/slack-interactions";
import { ChatWebhooksApiLive } from "../src/routes/webhooks/slack";
import { WorkspaceFeatures } from "../src/workspace-features/workspace-features";

const failingIngest = Layer.succeed(
  ChatIngest,
  ChatIngest.of({
    accept: () => Effect.fail(new Transient({ reason: "store down" })),
    fetchReplies: () => Effect.void,
    followUps: () => Effect.void,
    processPersisted: () => Effect.void,
    processSealed: () => Effect.void,
    receive: () => Effect.fail(new Transient({ reason: "store down" })),
    verify: () => Effect.fail(new Transient({ reason: "store down" })),
  })
);

const unreachedInteractions = SlackInteractionsLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      failingIngest,
      Layer.mock(SlackActors, {}),
      Layer.mock(Membership, {}),
      Layer.mock(WorkspaceFeatures, {}),
      Layer.mock(AssistantIntents, {})
    )
  )
);

const status = async (path: string) => {
  const { handler, dispose } = HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(HttpApi.make("avazal").add(ChatWebhooksApi)).pipe(
        Layer.provide(ChatWebhooksApiLive),
        Layer.provide(Layer.merge(failingIngest, unreachedInteractions))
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
