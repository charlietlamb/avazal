import { expect } from "bun:test";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import { ExternalId } from "@avazal/schema/chat-ids";
import { makeSlackFake, SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted } from "effect";
import { SlackConfig } from "../src/config";
import { makeSlackProvider } from "../src/slack-provider";
import { SlackWireLive } from "../src/wire";

const NoBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);

const Config = Layer.effect(
  SlackConfig,
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const botToken = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
    return {
      apiUrl: fake.apiUrl,
      appId: Option.some("A0FAKEAPP"),
      appListed: true,
      canvasRichWrites: true,
      appToken: Option.none(),
      botToken: Option.some(Redacted.make(botToken)),
      signingSecret: Option.none(),
      socketMode: false,
    };
  })
);

const Live = SlackWireLive.pipe(
  Layer.provideMerge(Layer.mergeAll(Config, NoBudget)),
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.scoped(SlackFake, makeSlackFake()),
      FetchHttpClient.layer
    )
  )
);

const actIn = (workspaceExternalId: string) =>
  Effect.flatMap(makeSlackProvider, (provider) =>
    provider
      .act({
        actionId: "approve",
        actorMemberId: ExternalId.make(DEFAULT_WORKSPACE.alice),
        blockId: null,
        conversationId: ExternalId.make(DEFAULT_WORKSPACE.general),
        messageId: ExternalId.make("1.000001"),
        payload: [
          {
            type: "actions",
            block_id: "refund",
            elements: [
              { type: "button", action_id: "approve", value: "refund" },
            ],
          },
        ],
        value: "refund",
        workspaceExternalId: ExternalId.make(workspaceExternalId),
      })
      .pipe(Effect.flip)
  );

const updates = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.requests()),
  (requests) =>
    requests.filter((request) => request.method === "chat.update").length
);

it.live(Live)("app actions with the global bot token", (it) => {
  it.effect("refuses a workspace the bot token does not belong to", () =>
    Effect.gen(function* () {
      const failure = yield* actIn("T0REALWORK");
      expect(failure).toMatchObject({
        _tag: "Rejected",
        reason: "Open this action in Slack to continue",
      });
      expect(yield* updates).toBe(0);
    })
  );

  it.effect(
    "does not fabricate execution in the bot token's own workspace",
    () =>
      Effect.gen(function* () {
        const failure = yield* actIn(DEFAULT_WORKSPACE.team);
        expect(failure).toMatchObject({ _tag: "Rejected" });
        expect(yield* updates).toBe(0);
        expect(failure).toMatchObject({
          reason: "Open this action in Slack to continue",
        });
      })
  );
});
