import type {
  ActivityDoneKey,
  ActivityDonePage,
} from "@avazal/schema/chat/messages/saved";

import { sameMessageKey } from "@/chat/messages/message-key";

const EMPTY: ActivityDonePage = { items: [] };

export const withoutDone = (
  page: ActivityDonePage | undefined,
  key: ActivityDoneKey
): ActivityDonePage => ({
  items: (page ?? EMPTY).items.filter((item) => !sameMessageKey(item, key)),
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
