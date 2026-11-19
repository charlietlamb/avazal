import type { Database } from "@avazal/db/client";
import { chatConversation, workDocument } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { and, eq } from "drizzle-orm";

const query = tracedQuery("WorkDocuments");
const work = (organizationId: string, workItemId: WorkItemId) =>
  and(
    eq(workDocument.organizationId, organizationId),
    eq(workDocument.workItemId, workItemId)
  );

export const workDocumentsStore = (db: typeof Database.Service) => ({
  list: (organizationId: string, workItemId: WorkItemId) =>
    query("list")(() =>
      db
        .select({ documentId: workDocument.documentId })
        .from(workDocument)
        .where(work(organizationId, workItemId))
        .orderBy(workDocument.documentId)
    ),
  link: (
    organizationId: string,
    workItemId: WorkItemId,
    documentId: DocumentId,
    conversationId: ConversationId
  ) =>
    query("link")(() =>
      db
        .insert(workDocument)
        .values({ organizationId, workItemId, documentId, conversationId })
        .onConflictDoNothing()
    ),
  unlink: (
    organizationId: string,
    workItemId: WorkItemId,
    documentId: DocumentId
  ) =>
    query("unlink")(() =>
      db
        .delete(workDocument)
        .where(
          and(
            work(organizationId, workItemId),
            eq(workDocument.documentId, documentId)
          )
        )
    ),
  backlinks: (organizationId: string, documentId: DocumentId) =>
    query("backlinks")(() =>
      db
        .select({
          workItemId: workDocument.workItemId,
          conversationId: workDocument.conversationId,
          workspaceId: chatConversation.workspaceId,
        })
        .from(workDocument)
        .innerJoin(
          chatConversation,
          and(
            eq(chatConversation.id, workDocument.conversationId),
            eq(chatConversation.organizationId, workDocument.organizationId)
          )
        )
        .where(
          and(
            eq(workDocument.organizationId, organizationId),
            eq(workDocument.documentId, documentId)
          )
        )
        .orderBy(workDocument.workItemId)
    ),
});
