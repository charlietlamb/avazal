import { chatMessage } from "@avazal/db/schema";
import { eq, isNull, or } from "drizzle-orm";

export const showsInChannelSql = or(
  isNull(chatMessage.threadRootId),
  eq(chatMessage.threadRootId, chatMessage.externalId),
  eq(chatMessage.isBroadcast, true)
);
