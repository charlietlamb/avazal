import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";

const contentOf = (body: {
  readonly text?: string;
  readonly content?: RichText;
}): RichText => body.content ?? plainRichText(body.text ?? "");

export const PublicWorkspacesLive = HttpApiBuilder.group(
  PublicApi,
  "workspaces",
  (handlers) =>
    handlers.handle("list", () => delegate((api) => api.chatWorkspaces.list()))
);

export const PublicConversationsLive = HttpApiBuilder.group(
  PublicApi,
  "conversations",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        delegate((api) => api.chatRead.sidebar({ urlParams: payload }))
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.chatRead.conversation({ path: payload }))
      )
);

export const PublicMessagesLive = HttpApiBuilder.group(
  PublicApi,
  "messages",
  (handlers) =>
    handlers
      .handle("list", ({ payload: { conversationId, ...page } }) =>
        delegate((api) =>
          api.chatRead.messages({ path: { conversationId }, urlParams: page })
        )
      )
      .handle("replies", ({ payload }) =>
        delegate((api) => api.chatRead.replies({ path: payload }))
      )
      .handle("search", ({ payload }) =>
        delegate((api) =>
          api.chatSearch.search({
            urlParams: {
              ...payload,
              type: payload.type ?? "messages",
              threads: payload.threads ?? false,
              sort: payload.sort ?? "relevant",
            },
          })
        )
      )
      .handle(
        "send",
        ({ payload: { conversationId, threadRootId, broadcast, ...body } }) =>
          delegate((api) =>
            api.chatWrite.send({
              path: { conversationId },
              payload: {
                content: contentOf(body),
                threadRootId,
                broadcast: broadcast ?? false,
                fileIds: [],
              },
            })
          )
      )
      .handle("edit", ({ payload: { conversationId, messageId, ...body } }) =>
        delegate((api) =>
          api.chatWrite.edit({
            path: { conversationId, messageId },
            payload: { content: contentOf(body) },
          })
        )
      )
      .handle("react", ({ payload }) =>
        delegate((api) => api.chatWrite.react({ path: payload }))
      )
);
