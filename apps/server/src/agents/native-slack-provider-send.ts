import { createHash } from "node:crypto";
import type { SlackNative } from "@avazal/ambient/ports/slack-native";
import { backgroundReads } from "@avazal/chat/ports/read-priority";
import type { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { SlackChannelId, SlackMessageId } from "@avazal/schema/chat/ids";
import { isValidDate, tsToDate } from "@avazal/slack/mapping/ts";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import { PostedRef } from "@avazal/slack/schemas/responses";
import {
  budgetWait,
  type SlackWireShape,
  type WireError,
} from "@avazal/slack/transport/wire";
import { Duration, Effect, Option, Schema } from "effect";
import type { NativeSlackAccess } from "./native-slack-provider-access";

type Send = typeof SlackNative.Service.send;
type Destination = typeof SlackNative.Service.destination;
type Outcome = Effect.Effect.Success<ReturnType<Send>>;

const throttled = (
  error: Extract<WireError, { _tag: "RateLimited" }>
): Outcome => ({
  _tag: "Throttled",
  retryAfterMs: Duration.toMillis(error.retryAfter),
});

const rejected = { _tag: "Rejected" } as const;
const uncertain = { _tag: "Uncertain" } as const;
const dmId = /^D[A-Z0-9]+$/;
const OpenedDm = Schema.Struct({
  channel: Schema.Struct({
    id: Schema.String,
    is_im: Schema.optional(Schema.Boolean),
    user: Schema.optional(Schema.String),
  }),
});

const clientMessageId = (key: string) => {
  const id = createHash("sha256").update(`native-slack:${key}`).digest("hex");
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-8${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
};

const safeText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const postFailure = (error: WireError): Outcome => {
  if (error._tag === "RateLimited") {
    return throttled(error);
  }
  return error._tag === "OutcomeUnknown" ||
    error._tag === "Transient" ||
    (error._tag === "SlackApiError" &&
      (error.error === "undecodable_response" ||
        error.error === "duplicate_message" ||
        error.error === "unknown_error"))
    ? uncertain
    : rejected;
};

export const makeNativeSlackSend = (
  access: NativeSlackAccess,
  workspaceBot: Effect.Effect.Success<typeof makeWorkspaceBotCredentials>,
  wire: SlackWireShape,
  preference: (member: Parameters<Destination>[0]) => Effect.Effect<boolean>
): Send =>
  Effect.fn("NativeSlackProvider.send")(
    function* (owner, approved, key, text) {
      const user = yield* access.caller(owner, approved);
      if (
        Option.isNone(user) ||
        !(yield* preference(owner)) ||
        text.trim() === "" ||
        text.length > 3000
      ) {
        return rejected;
      }
      const { token, grant } = yield* workspaceBot(approved.workspaceId);
      const caller = { token, teamId: user.value.teamId };
      const bot = yield* wire.call("auth.test", {}, AuthTest, {
        ...caller,
        teamId: null,
      });
      if (
        bot.team_id !== caller.teamId ||
        !bot.bot_id ||
        bot.user_id !== grant.botUserId ||
        bot.user_id === approved.memberId
      ) {
        return rejected;
      }
      const dm = yield* wire.call(
        "conversations.open",
        { users: approved.memberId, return_im: true },
        OpenedDm,
        caller
      );
      const channel = dm.channel.id;
      if (
        !(
          dmId.test(channel) &&
          dm.channel.is_im !== false &&
          (dm.channel.user === undefined ||
            dm.channel.user === approved.memberId) &&
          (yield* access.isCurrent(owner, approved, caller.teamId)) &&
          (yield* preference(owner))
        )
      ) {
        return rejected;
      }
      return yield* wire
        .call(
          "chat.postMessage",
          {
            channel,
            text: safeText(text),
            mrkdwn: false,
            parse: "none",
            link_names: false,
            unfurl_links: false,
            unfurl_media: false,
            client_msg_id: clientMessageId(key),
          },
          PostedRef,
          caller
        )
        .pipe(
          Effect.map(
            (posted): Outcome =>
              posted.channel === channel && isValidDate(tsToDate(posted.ts))
                ? {
                    _tag: "Accepted",
                    receipt: {
                      channelId: SlackChannelId.make(channel),
                      messageId: SlackMessageId.make(posted.ts),
                    },
                  }
                : uncertain
          ),
          Effect.catchAll((error) => Effect.succeed(postFailure(error)))
        );
    },
    (effect) =>
      effect.pipe(
        Effect.catchAll((error) =>
          Effect.succeed(
            error._tag === "RateLimited" ? throttled(error) : rejected
          )
        ),
        Effect.locally(budgetWait, Duration.zero),
        Effect.locally(backgroundReads, false)
      )
  );
