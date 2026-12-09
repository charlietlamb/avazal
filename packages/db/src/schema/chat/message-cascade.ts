import { foreignKey, type PgColumn } from "drizzle-orm/pg-core";
import { chatMessage } from "./messages";

export const messageCascade = (
  name: string,
  table: { readonly conversationId: PgColumn; readonly messageId: PgColumn }
) =>
  foreignKey({
    name,
    columns: [table.conversationId, table.messageId],
    foreignColumns: [chatMessage.conversationId, chatMessage.externalId],
  }).onDelete("cascade");
