import type {
  ActivityDoneKey,
  ActivityDonePage,
} from "@avazal/schema/chat-saved";

const EMPTY: ActivityDonePage = { items: [] };

const sameKey = (left: ActivityDoneKey, right: ActivityDoneKey) =>
  left.conversationId === right.conversationId &&
  left.messageId === right.messageId;

export const withoutDone = (
  page: ActivityDonePage | undefined,
  key: ActivityDoneKey
): ActivityDonePage => ({
  items: (page ?? EMPTY).items.filter((item) => !sameKey(item, key)),
});

export const withDone = (
  page: ActivityDonePage | undefined,
  key: ActivityDoneKey,
  doneAt: Date
): ActivityDonePage => ({
  items: [
    {
      conversationId: key.conversationId,
      messageId: key.messageId,
      doneAt,
    },
    ...withoutDone(page, key).items,
  ],
});
