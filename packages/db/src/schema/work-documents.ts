import type { ConversationId } from "@avazal/schema/chat/ids";
import type { DocumentId } from "@avazal/schema/documents/documents";
import { index, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { sameTenant } from "./columns";
import { fileNode } from "./documents/documents";
import { workItem } from "./work-items";

export const workDocument = pgTable(
  "work_document",
  {
    organizationId: text("organization_id").notNull(),
    workItemId: uuid("work_item_id").notNull(),
    documentId: text("document_id").$type<DocumentId>().notNull(),
    conversationId: text("conversation_id").$type<ConversationId>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workItemId, t.documentId] }),
    sameTenant(
      "work_document_item_tenant_fk",
      [t.workItemId, t.organizationId],
      [workItem.id, workItem.organizationId]
    ),
    sameTenant(
      "work_document_document_tenant_fk",
      [t.documentId, t.organizationId],
      [fileNode.id, fileNode.organizationId]
    ),
    index("work_document_backlinks_idx").on(t.organizationId, t.documentId),
  ]
);
