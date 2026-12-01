import type { ConversationAction } from "@avazal/schema/chat/api/channels";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import type { InternalClient } from "../internal-api";
import { paginate, timeOf } from "../page";
import { unsupported } from "../target";
import { chatConversation, chatMessages, memberNames } from "./shape-slack";
import { conversationOf, memberIdsOf, workspaceOf } from "./slack-ids";
import type { ConversationProvider } from "./types";

const FIRST_PAGE = 30;

const matches = (query: string | undefined, title: string) =>
  query === undefined || title.toLowerCase().includes(query.toLowerCase());

export const slackConversations: ConversationProvider = {
  list: (payload) =>
    Effect.flatMap(workspaceOf(payload.account), (workspaceId) =>
      paginate(
        "conversations.list",
        payload,
        {
          key: ({ lastMessageAt, id }) => [timeOf(lastMessageAt), id],
          order: ["desc", "asc"],
        },
        (api) =>
          payload.membership === "all"
            ? api.chatChannels
                .directory({
                  path: { workspaceId },
                  urlParams: { query: payload.query },
                })
                .pipe(
                  Effect.map(({ channels }) =>
                    channels.map(({ conversation, memberCount, joined }) =>
                      chatConversation(conversation, { memberCount, joined })
                    )
                  )
                )
            : api.chatRead.sidebar({ urlParams: { workspaceId } }).pipe(
                Effect.map(({ rows, members }) => {
                  const names = memberNames(members);
                  return rows
                    .map(({ conversation, unread, mentions }) =>
                      chatConversation(conversation, {
                        unread,
                        mentions,
                        names,
                      })
                    )
                    .filter(({ title }) => matches(payload.query, title));
                })
              )
      )
    ),

  get: (id) =>
    Effect.flatMap(conversationOf(id), (conversationId) =>
      delegate((api) =>
        Effect.gen(function* () {
          const detail = yield* api.chatRead.conversation({
            path: { conversationId },
          });
          const history = yield* api.chatRead.messages({
            path: { conversationId },
            urlParams: { limit: FIRST_PAGE },
          });
          return {
            conversation: chatConversation(detail.conversation, {
              memberCount: detail.memberCount,
              names: memberNames(history.members),
            }),
            messages: history.messages
              .toReversed()
              .map(chatMessages(history.members)),
            hasOlder: history.hasOlder,
            draft: null,
          };
        })
      )
    ),

  create: ({ account, members, name, private: isPrivate, purpose }) =>
    Effect.gen(function* () {
      const workspaceId = yield* workspaceOf(account);
      if (members !== undefined) {
        const memberIds = yield* memberIdsOf(members);
        return yield* delegateWith(
          (api) =>
            api.chatChannels.openDm({
              path: { workspaceId },
              payload: { memberIds },
            }),
          (conversation) => chatConversation(conversation)
        );
      }
      if (name === undefined) {
        return yield* unsupported(
          "Pass name for a channel or members for a DM."
        );
      }
      return yield* delegateWith(
        (api) =>
          api.chatChannels.create({
            path: { workspaceId },
            payload: { name, private: isPrivate ?? false, purpose },
          }),
        (conversation) => chatConversation(conversation)
      );
    }),

  update: ({
    id,
    name,
    topic,
    purpose,
    joined,
    open,
    addMembers,
    removeMembers,
    read,
    archived,
  }) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(id);
      const added = yield* memberIdsOf(addMembers ?? []);
      const removed = yield* memberIdsOf(removeMembers ?? []);
      const act = (api: InternalClient, action: ConversationAction) =>
        api.chatChannels.act({ path: { conversationId, action } });
      return yield* delegate((api) =>
        Effect.gen(function* () {
          if (
            name !== undefined ||
            topic !== undefined ||
            purpose !== undefined
          ) {
            yield* api.chatChannels.update({
              path: { conversationId },
              payload: { name, topic, purpose },
            });
          }
          if (joined !== undefined) {
            yield* act(api, joined ? "join" : "leave");
          }
          if (open === false) {
            yield* act(api, "close");
          }
          if (added.length > 0) {
            yield* api.chatChannels.invite({
              path: { conversationId },
              payload: { memberIds: added },
              headers: {},
            });
          }
          for (const memberId of removed) {
            yield* api.chatChannels.kick({
              path: { conversationId, memberId },
            });
          }
          if (read !== undefined) {
            const { messages } = yield* api.chatRead.messages({
              path: { conversationId },
              urlParams: { limit: 1 },
            });
            const newest = messages.at(-1);
            if (newest !== undefined) {
              yield* api.realtime.read({
                payload: {
                  conversationId,
                  messageId: newest.id,
                  unread: !read,
                },
              });
            }
          }
          if (archived !== undefined) {
            yield* act(api, archived ? "archive" : "unarchive");
          }
          const detail = yield* api.chatRead.conversation({
            path: { conversationId },
          });
          return chatConversation(detail.conversation, {
            memberCount: detail.memberCount,
          });
        })
      );
    }),
};
