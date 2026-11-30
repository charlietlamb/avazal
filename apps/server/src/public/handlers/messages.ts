import { SEARCH_PAGE } from "@avazal/schema/chat/api/search";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  plainRichText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { messageContext, threadRootOf, withMarkdown } from "../message-context";
import { type Key, openPage, timeOf } from "../page";

const contentOf = (body: {
  readonly text?: string;
  readonly content?: RichText;
}): RichText => body.content ?? plainRichText(body.text ?? "");

const beforeOf = (key: Key | undefined) =>
  key === undefined ? undefined : ExternalId.make(String(key[0]));

const threadOf = (conversationId: ConversationId, messageId: ExternalId) =>
  delegate((api) =>
    api.chatRead.replies({ path: { conversationId, messageId } })
  );

export const PublicMessagesLive = HttpApiBuilder.group(
  PublicApi,
  "messages",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("messages.list", payload);
          return yield* delegateWith(
            (api) =>
              api.chatRead.messages({
                path: { conversationId: payload.conversationId },
                urlParams: {
                  before: beforeOf(pager.after),
                  limit: pager.limit,
                },
              }),
            (history) => ({
              members: history.members,
              ...pager.page(
                history.messages
                  .toReversed()
                  .map(withMarkdown(history.members)),
                (message) => [message.id],
                history.hasOlder
              ),
            })
          );
        })
      )
      .handle("get", ({ payload: { conversationId, messageId } }) =>
        Effect.gen(function* () {
          const page = yield* threadOf(conversationId, messageId);
          if (HttpServerResponse.isServerResponse(page)) {
            return page;
          }
          const rootId = threadRootOf(page.root);
          if (rootId === null || rootId === messageId) {
            return messageContext(page, rootId === null ? null : page);
          }
          const thread = yield* threadOf(conversationId, rootId);
          return HttpServerResponse.isServerResponse(thread)
            ? thread
            : messageContext(page, thread);
        })
      )
      .handle("replies", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("messages.replies", payload);
          return yield* delegateWith(
            (api) =>
              api.chatRead.replies({
                path: {
                  conversationId: payload.conversationId,
                  messageId: payload.messageId,
                },
              }),
            (thread) => {
              const markdown = withMarkdown(thread.members);
              return {
                root: markdown(thread.root),
                members: thread.members,
                ...pager.slice(thread.replies.map(markdown), {
                  key: (reply) => [timeOf(reply.sentAt), reply.id],
                  order: ["asc", "asc"],
                }),
              };
            }
          );
        })
      )
      .handle("search", ({ payload }) =>
        Effect.gen(function* () {
          const { cursor: _cursor, limit: _limit, ...query } = payload;
          const pager = yield* openPage("messages.search", payload);
          return yield* delegateWith(
            (api) =>
              api.chatSearch.search({
                urlParams: {
                  ...query,
                  type: query.type ?? "messages",
                  threads: query.threads ?? false,
                  sort: query.sort ?? "relevant",
                  limit: SEARCH_PAGE,
                },
              }),
            (found) => {
              const markdown = withMarkdown(found.members);
              return {
                members: found.members,
                ...pager.ranked(
                  found.messages.map((hit) => ({
                    ...hit,
                    message: markdown(hit.message),
                  }))
                ),
              };
            }
          );
        })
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
      .handle(
        "draft",
        ({ payload: { conversationId, threadRootId, ...body } }) =>
          delegate((api) =>
            api.chatSaved.saveDraft({
              payload: {
                conversationId,
                threadRootId: threadRootId ?? null,
                content: contentOf(body),
                files: [],
                source: "avazal",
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
