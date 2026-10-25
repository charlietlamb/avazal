import { RateBudgets } from "@avazal/chat/rate-budgets";
import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Layer, Option, type Redacted } from "effect";
import { SlackConfig } from "../src/config";
import { SlackWireLive } from "../src/wire";

export const SANDBOX_TEAM = "T0CB9435L4X";
export const SANDBOX_CHANNELS = ["C0CBZASTGE8"] as const;

const LocalBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);

const SandboxConfig = Layer.succeed(SlackConfig, {
  apiUrl: "https://slack.com/api",
  appId: Option.none(),
  appListed: false,
  appToken: Option.none(),
  botToken: Option.none(),
  signingSecret: Option.none(),
  socketMode: false,
});

export const SandboxWire = SlackWireLive.pipe(
  Layer.provide(
    Layer.mergeAll(SandboxConfig, LocalBudget, FetchHttpClient.layer)
  )
);

export const botCaller = Effect.map(
  Config.redacted("SLACK_BOT_TOKEN"),
  (token: Redacted.Redacted) => ({ token, teamId: SANDBOX_TEAM })
);
