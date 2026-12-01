import { Schema } from "effect";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackFileId,
  SlackListItemId,
} from "../chat/ids";
import { DocumentId, FileNode } from "../documents/documents";
import { WorkItemId } from "./work";

export const WorkDocument = Schema.Union(
  Schema.TaggedStruct("Readable", { node: FileNode }),
  Schema.TaggedStruct("Restricted", { documentId: DocumentId })
);
export type WorkDocument = typeof WorkDocument.Type;

export const DocumentWorkItem = Schema.Struct({
  id: WorkItemId,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  listId: SlackFileId,
  rowId: SlackListItemId,
  title: Schema.String,
});
export type DocumentWorkItem = typeof DocumentWorkItem.Type;
