import type { ConversationAction } from "@avazal/schema/chat/api/channels";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { UpdateConversation } from "@avazal/schema/public/conversations";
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

type Step = (api: InternalClient) => Effect.Effect<unknown, unknown>;

const ifSet = (condition: boolean, step: Step): readonly Step[] =>
  condition ? [step] : [];

const act =
  (conversationId: ConversationId, action: ConversationAction): Step =>
  (api) =>
    api.chatChannels.act({ path: { conversationId, action } });

const markRead =
  (conversationId: ConversationId, read: boolean): Step =>
  (api) =>
    api.chatRead
      .messages({ path: { conversationId }, urlParams: { limit: 1 } })
      .pipe(
        Effect.flatMap(({ messages }) => {
          const newest = messages.at(-1);
          return newest === undefined
            ? Effect.void
            : api.realtime.read({
                payload: {
                  conversationId,
                  messageId: newest.id,
                  unread: !read,
                },
              });
        })
      );

const updateSteps = (
  conversationId: ConversationId,
  fields: typeof UpdateConversation.Type,
  added: readonly ExternalId[],
  removed: readonly ExternalId[]
): readonly Step[] => [
  ...ifSet(
    [fields.name, fields.topic, fields.purpose].some(
      (field) => field !== undefined
    ),
    (api) =>
      api.chatChannels.update({
        path: { conversationId },
        payload: {
          name: fields.name,
          topic: fields.topic,
          purpose: fields.purpose,
        },
      })
  ),
  ...ifSet(
    fields.joined !== undefined,
    act(conversationId, fields.joined ? "join" : "leave")
  ),
  ...ifSet(fields.open === false, act(conversationId, "close")),
  ...ifSet(added.length > 0, (api) =>
    api.chatChannels.invite({
      path: { conversationId },
      payload: { memberIds: added },
      headers: {},
    })
  ),
  ...removed.map(
    (memberId): Step =>
      (api) =>
        api.chatChannels.kick({ path: { conversationId, memberId } })
  ),
  ...ifSet(
    fields.read !== undefined,
    markRead(conversationId, fields.read === true)
  ),
  ...ifSet(
    fields.archived !== undefined,
    act(conversationId, fields.archived ? "archive" : "unarchive")
  ),
];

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

  update: (fields) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(fields.id);
      const added = yield* memberIdsOf(fields.addMembers ?? []);
      const removed = yield* memberIdsOf(fields.removeMembers ?? []);
      const steps = updateSteps(conversationId, fields, added, removed);
      return yield* delegate((api) =>
        Effect.gen(function* () {
          for (const step of steps) {
            yield* step(api);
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
