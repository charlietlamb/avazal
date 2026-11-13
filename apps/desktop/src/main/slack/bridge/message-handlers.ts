import { postMessageForm } from "@avazal/slack/mapping/messages/post-params";
import { Effect, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
import type { SlackHandlers } from "./slack-handler";

const Posted = Schema.Struct({ ts: Schema.String, message: Schema.Unknown });

export const messageHandlers: SlackHandlers<"SendMessage"> = {
  SendMessage: {
    resync: false,
    run: (teamId, request) =>
      Effect.flatMap(SlackWeb, (web) =>
        web.call(
          teamId,
          "chat.postMessage",
          postMessageForm(
            request.conversationId,
            {
              content: request.content,
              broadcast: request.broadcast,
              threadRootId: request.threadRootId ?? undefined,
            },
            request.clientMessageId
          ),
          Posted
        )
      ).pipe(Effect.map(({ ts, message }) => ({ messageId: ts, message }))),
  },
};
