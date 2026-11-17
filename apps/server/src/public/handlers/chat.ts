import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { type Key, openPage, paginate, timeOf } from "../page";
import { withinRun } from "../run-reach";

const contentOf = (body: {
  readonly text?: string;
  readonly content?: RichText;
}): RichText => body.content ?? plainRichText(body.text ?? "");

const beforeOf = (key: Key | undefined) =>
  key === undefined ? undefined : ExternalId.make(String(key[0]));

export const PublicWorkspacesLive = HttpApiBuilder.group(
  PublicApi,
  "workspaces",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginate(
        "workspaces.list",
        payload,
        {
          key: ({ workspace }) => [workspace.name, workspace.id],
          order: ["asc", "asc"],
        },
        (api) => api.chatWorkspaces.list()
      )
    )
);

export const PublicConversationsLive = HttpApiBuilder.group(
  PublicApi,
  "conversations",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "conversations.list",
          payload,
          {
            key: (row) => [
              timeOf(row.activeAt ?? row.conversation.latestMessageAt),
              row.conversation.id,
            ],
            order: ["desc", "asc"],
          },
          (api) =>
            api.chatRead
              .sidebar({
                urlParams: {
                  workspaceId: payload.workspaceId,
                  scope: payload.scope,
                },
              })
              .pipe(Effect.map((sidebar) => sidebar.rows))
        )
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
                history.messages.toReversed(),
                (message) => [message.id],
                history.hasOlder
              ),
            })
          );
        })
      )
      .handle("replies", ({ payload }) =>
        withinRun(
          payload.conversationId,
          payload.messageId,
          Effect.gen(function* () {
            const pager = yield* openPage("messages.replies", payload);
            return yield* delegateWith(
              (api) =>
                api.chatRead.replies({
                  path: {
                    conversationId: payload.conversationId,
                    messageId: payload.messageId,
                  },
                  urlParams: {},
                }),
              (thread) => ({
                root: thread.root,
                members: thread.members,
                ...pager.slice(thread.replies, {
                  key: (reply) => [timeOf(reply.sentAt), reply.id],
                  order: ["asc", "asc"],
                }),
              })
            );
          })
        )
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
                },
              }),
            (found) => ({
              members: found.members,
              ...pager.ranked(found.messages),
            })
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
