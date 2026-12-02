import { SlackNative } from "@avazal/ambient/ports/slack-native";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { NativeSlackRunnerLive } from "@avazal/ambient/services/native/native-runner";
import { Config, Effect, Layer } from "effect";
import { makeNativeSlackDecide } from "./native-slack-claude";
import { makeNativeSlackProvider } from "./native-slack-provider";

export const NativeSlackOrganizations = Config.array(
  Config.nonEmptyString(),
  "NATIVE_SLACK_ORGANIZATIONS"
).pipe(Config.withDefault([]));

const adapter = (organizations: readonly string[]) =>
  Layer.effect(
    SlackNative,
    Effect.gen(function* () {
      const allowed = new Set(organizations);
      return SlackNative.of({
        ...(yield* makeNativeSlackProvider),
        decide: yield* makeNativeSlackDecide,
        enabledFor: (organizationId) => allowed.has(organizationId),
      });
    })
  );

export const NativeSlackServerLive = Layer.unwrapEffect(
  Effect.map(NativeSlackOrganizations, (organizations) =>
    organizations.length === 0
      ? Layer.empty
      : NativeSlackRunnerLive.pipe(
          Layer.provide(TriggerStoreLive),
          Layer.provideMerge(adapter(organizations))
        )
  )
);
