import { RateBudgets } from "@avazal/chat/rate-budgets";
import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Layer, Option } from "effect";
import { SlackConfig } from "../src/config";
import { AuthTest } from "../src/schemas/auth-test";
import { type Caller, SlackWire, SlackWireLive } from "../src/wire";
import { assertSandboxTeam, SANDBOX_TEAM } from "./sandbox-team";

export const SANDBOX_CHANNELS = ["C0CBZASTGE8"] as const;

const LocalBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);

export const SandboxConfig = Layer.succeed(SlackConfig, {
  apiUrl: "https://slack.com/api",
  appId: Option.none(),
  appListed: false,
  canvasRichWrites: true,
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

export const botCaller = Effect.gen(function* () {
  const token = yield* Config.redacted("SLACK_BOT_TOKEN");
  const caller: Caller = { token, teamId: SANDBOX_TEAM };
  const who = yield* (yield* SlackWire).call("auth.test", {}, AuthTest, caller);
  yield* Effect.sync(() => assertSandboxTeam(who.team_id));
  return caller;
});
