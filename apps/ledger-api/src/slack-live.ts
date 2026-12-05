import { Keyring } from "@avazal/crypto/keys/keyring";
import { SlackApiLive } from "@avazal/ledger/sources/slack/api/slack-api-live";
import {
  SlackBudgetLive,
  SlackLimitsLive,
} from "@avazal/ledger/sources/slack/api/slack-budget";
import { CALLBACK_PATH } from "@avazal/ledger/sources/slack/app-manifest";
import { Shredder } from "@avazal/ledger/sources/slack/purge/shredder";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import { SlackRuntimeLive } from "@avazal/ledger/sources/slack/slack-live";
import { SlackInstallsLive } from "@avazal/ledger/sources/slack/store/slack-installs";
import { FetchHttpClient } from "@effect/platform";
import { Config, Effect, Layer, Option } from "effect";
import { SlackActorsLive } from "./auth/slack-actors";
import { LedgerApiConfig } from "./config";

const slackApp = Effect.gen(function* () {
  const clientId = yield* Config.option(
    Config.nonEmptyString("SLACK_CLIENT_ID")
  );
  if (Option.isNone(clientId)) {
    return Option.none();
  }
  const { apiOrigin } = yield* LedgerApiConfig;
  return Option.some(
    SlackApp.of({
      clientId: clientId.value,
      clientSecret: yield* Config.redacted("SLACK_CLIENT_SECRET"),
      redirectUri: `${apiOrigin}${CALLBACK_PATH}`,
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

const SlackApiHttpLive = SlackBudgetLive.pipe(
  Layer.provide(SlackApiLive.pipe(Layer.provide(FetchHttpClient.layer))),
  Layer.provideMerge(SlackLimitsLive)
);

const slackRuntime = (app: typeof SlackApp.Service) =>
  SlackRuntimeLive.pipe(
    Layer.provideMerge(SlackActorsLive.pipe(Layer.provide(SlackInstallsLive))),
    Layer.provide(Layer.succeed(SlackApp, app)),
    Layer.provide(SlackApiHttpLive),
    Layer.provide(ShredderLive)
  );

type SlackRuntime = ReturnType<typeof slackRuntime>;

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
