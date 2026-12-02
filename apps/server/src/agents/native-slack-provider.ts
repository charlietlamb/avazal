import type { SlackNative } from "@avazal/ambient/ports/slack-native";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { slackDmOn } from "@avazal/schema/chat/notices/notice-settings";
import type { Member } from "@avazal/schema/principal";
import { SlackWire } from "@avazal/slack/transport/wire";
import { Effect, Option } from "effect";
import { makeNativeSlackAccess } from "./native-slack-provider-access";
import { makeNativeSlackEvidence } from "./native-slack-provider-evidence";
import { makeNativeSlackSend } from "./native-slack-provider-send";

type Provider = Pick<
  typeof SlackNative.Service,
  "destination" | "canRead" | "evidence" | "send"
>;

export const makeNativeSlackProvider = Effect.gen(function* () {
  const access = yield* makeNativeSlackAccess;
  const preferences = yield* ChatPreferencesStore;
  const workspaceBot = yield* makeWorkspaceBotCredentials;
  const wire = yield* SlackWire;

  const preference = (owner: Member) =>
    Effect.map(preferences.get(owner), ({ notices }) =>
      slackDmOn(notices, "agent")
    );

  const destination: Provider["destination"] = Effect.fn(
    "NativeSlackProvider.destination"
  )(
    function* (owner, approved) {
      if (Option.isNone(yield* access.caller(owner, approved))) {
        return "changed" as const;
      }
      return (yield* preference(owner))
        ? ("approved" as const)
        : ("dm_off" as const);
    },
    Effect.catchAll(() => Effect.succeed("changed" as const))
  );

  const canRead: Provider["canRead"] = (owner, input) =>
    access
      .readable(owner, input)
      .pipe(
        Effect.map(Option.isSome),
        Effect.withSpan("NativeSlackProvider.canRead")
      );

  return {
    destination,
    canRead,
    evidence: makeNativeSlackEvidence(access, wire),
    send: makeNativeSlackSend(access, workspaceBot, wire, preference),
  } satisfies Provider;
});
