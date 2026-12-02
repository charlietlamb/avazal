import { SlackNative } from "@avazal/ambient/ports/slack-native";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { NativeSlackRunnerLive } from "@avazal/ambient/services/native/native-runner";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatTokensLive } from "@avazal/chat-sync/services/connections/chat-tokens";
import { Config, Context, Effect, Layer } from "effect";
import { makeNativeSlackDecide } from "./native-slack-claude";
import { makeNativeSlackProvider } from "./native-slack-provider";

export class NativeSlackOrganizations extends Context.Tag(
  "@avazal/server/NativeSlackOrganizations"
)<NativeSlackOrganizations, ReadonlySet<string>>() {}

export const NativeSlackOrganizationsLive = Layer.effect(
  NativeSlackOrganizations,
  Config.array(Config.nonEmptyString(), "NATIVE_SLACK_ORGANIZATIONS").pipe(
    Config.withDefault([]),
    Effect.map((organizations) => new Set(organizations))
  )
);

const adapter = (allowed: ReadonlySet<string>) =>
  Layer.effect(
    SlackNative,
    Effect.gen(function* () {
      return SlackNative.of({
        ...(yield* makeNativeSlackProvider),
        decide: yield* makeNativeSlackDecide,
        enabledFor: (organizationId) => allowed.has(organizationId),
      });
    })
  ).pipe(Layer.provide(Layer.merge(ChatTokensLive, ChatPreferencesStoreLive)));

export const NativeSlackServerLive = Layer.unwrapEffect(
  Effect.map(NativeSlackOrganizations, (organizations) =>
    organizations.size === 0
      ? Layer.empty
      : NativeSlackRunnerLive.pipe(
          Layer.provide(TriggerStoreLive),
          Layer.provideMerge(adapter(organizations))
        )
  )
);
