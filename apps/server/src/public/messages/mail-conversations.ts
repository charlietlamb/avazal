import type { ThreadAction } from "@avazal/schema/mail/ai";
import type { ThreadKey } from "@avazal/schema/mail/api/inbox";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { type Key, openPage, timeOf } from "../page";
import { unsupported } from "../target";
import { mailConversation, threadMessages } from "./shape-mail";
import type { ConversationProvider } from "./types";

const afterThread = (key: Key | undefined): ThreadKey | undefined =>
  key === undefined
    ? undefined
    : { lastMessageAt: new Date(Number(key[0])), id: String(key[1]) };

const threadActions = ({
  archived,
  read,
}: {
  readonly archived?: boolean;
  readonly read?: boolean;
}): readonly ThreadAction[] => [
  ...(read === undefined ? [] : [read ? "markRead" : "markUnread"] as const),
  ...(archived === undefined
    ? []
    : [archived ? "archive" : "unarchive"] as const),
];

export const mailConversations: ConversationProvider = {
  list: (payload) =>
    Effect.gen(function* () {
      const pager = yield* openPage("conversations.list", payload);
      return yield* delegateWith(
        (api) =>
          api.inbox.threads({
            urlParams: {
              tab: payload.tab ?? "all",
              folder: payload.folder,
              limit: pager.limit + 1,
              after: afterThread(pager.after),
            },
          }),
        ({ threads }) =>
          pager.page(threads.map(mailConversation), (conversation) => [
            timeOf(conversation.lastMessageAt),
            conversation.id,
          ])
      );
    }),

  get: (id) =>
    delegateWith(
      (api) => api.inbox.thread({ path: { threadId: id } }),
      (detail) => ({ ...threadMessages(detail), hasOlder: false })
    ),

  create: () =>
    unsupported(
      "Email threads start when you write an email: use messages_create with to and subject."
    ),

  update: ({ id, ...fields }) =>
    Effect.gen(function* () {
      const { name, topic, purpose, joined, open, addMembers, removeMembers } =
        fields;
      if (
        [name, topic, purpose, joined, open, addMembers, removeMembers].some(
          (field) => field !== undefined
        )
      ) {
        return yield* unsupported(
          "Email threads only take archived and read."
        );
      }
      return yield* delegate((api) =>
        Effect.gen(function* () {
          for (const action of threadActions(fields)) {
            yield* api.inbox.act({
              path: { threadId: id },
              payload: { action },
            });
          }
          const detail = yield* api.inbox.thread({ path: { threadId: id } });
          return mailConversation(detail.thread);
        })
      );
    }),
};
