import { Keyring } from "@avazal/crypto/keys/keyring";
import { SentLogLive } from "@avazal/ledger/sent/store/sent-log-live";
import { SlackApiLive } from "@avazal/ledger/sources/slack/api/slack-api-live";
import { SlackBotSenderLive } from "@avazal/ledger/sources/slack/api/slack-bot-sender";
import {
  SlackBudgetLive,
  SlackLimitsLive,
} from "@avazal/ledger/sources/slack/api/slack-budget";
import { Shredder } from "@avazal/ledger/sources/slack/purge/shredder";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import { SlackRuntimeLive } from "@avazal/ledger/sources/slack/slack-live";
import { SlackConnectionsLive } from "@avazal/ledger/sources/slack/store/slack-connections";
import { JevMeterLive } from "@avazal/ledger/store/usage/jev-meter-live";
import { SlackSenderOff } from "@avazal/ledger/triggers/slack-sender";
import { FetchHttpClient } from "@effect/platform";
import { Config, Effect, Layer, Option } from "effect";
import { AgentTurnLive } from "./agent/eve";
import { SlackAgentLive } from "./agent/slack-agent-live";
import { SlackActorsLive } from "./auth/slack-actors";
import { SITE_ORIGIN } from "./config";
import { SLACK_CALLBACK_PATH } from "./routes/slack";

const slackApp = Effect.gen(function* () {
  const clientId = yield* Config.option(
    Config.nonEmptyString("SLACK_CLIENT_ID")
  );
  if (Option.isNone(clientId)) {
    return Option.none();
  }
  const siteOrigin = yield* Config.url("SITE_ORIGIN").pipe(
    Config.withDefault(new URL(SITE_ORIGIN))
  );
  return Option.some(
    SlackApp.of({
      clientId: clientId.value,
      clientSecret: yield* Config.redacted("SLACK_CLIENT_SECRET"),
      redirectUri: new URL(SLACK_CALLBACK_PATH, siteOrigin).href,
      signingSecrets: [yield* Config.redacted("SLACK_SIGNING_SECRET")],
    })
  );
});

const ShredderLive = Layer.effect(
  Shredder,
  Effect.map(Keyring, (keyring) => ({
    shred: (scope) => Effect.asVoid(keyring.destroy(scope)),
  }))
);

export const SlackApiHttpLive = SlackBudgetLive.pipe(
  Layer.provide(SlackApiLive.pipe(Layer.provide(FetchHttpClient.layer))),
  Layer.provideMerge(SlackLimitsLive)
);

const slackRuntime = (app: typeof SlackApp.Service) =>
  SlackRuntimeLive.pipe(
    Layer.provideMerge(SlackActorsLive),
    Layer.provideMerge(Layer.succeed(SlackApp, app)),
    Layer.provide(
      SlackAgentLive.pipe(
        Layer.provide(
          Layer.mergeAll(SlackConnectionsLive, AgentTurnLive, JevMeterLive)
        )
      )
    ),
    Layer.provide(SlackApiHttpLive),
    Layer.provide(ShredderLive)
  );

type SlackRuntime = ReturnType<typeof slackRuntime>;

const SlackBotSenderHttpLive = SlackBotSenderLive.pipe(
  Layer.provide(SentLogLive),
  Layer.provide(SlackConnectionsLive),
  Layer.provide(SlackApiHttpLive)
);

export const SlackSenderLive = Layer.unwrapEffect(
  Effect.map(
    slackApp,
    Option.match({
      onNone: (): typeof SlackBotSenderHttpLive => SlackSenderOff,
      onSome: () => SlackBotSenderHttpLive,
    })
  )
);

export const SlackAppLive = Layer.unwrapEffect(
  Effect.map(
    slackApp,
    Option.match({
      onNone: (): Layer.Layer<
        never,
        Layer.Layer.Error<SlackRuntime>,
        Layer.Layer.Context<SlackRuntime>
      > => Layer.empty,
      onSome: slackRuntime,
    })
  )
);
