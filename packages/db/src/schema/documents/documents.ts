import {
  DocumentOperationState,
  DocumentRevisionOrigin,
  FileNodeKind,
} from "@avazal/schema/documents/documents";
import { DocumentBodyWrite } from "@avazal/schema/documents/sync";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { chatConversation } from "../chat/conversations";
import { chatWorkspace } from "../chat/workspaces";
import { instant, oneOf } from "../columns";
import { sealed } from "../crypto/columns";

export const fileNode = pgTable(
  "file_nodes",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    name: sealed("name").notNull(),
    kind: text("kind").$type<FileNodeKind>().notNull(),
    revisionId: text("revision_id"),
    version: integer("version").notNull().default(0),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
    archivedAt: instant("archived_at"),
  },
  (t) => [
    unique("file_nodes_tenant_unique").on(t.id, t.organizationId),
    foreignKey({
      name: "file_nodes_parent_fk",
      columns: [t.parentId, t.organizationId],
      foreignColumns: [t.id, t.organizationId],
    }),
    oneOf("file_nodes_kind", t.kind, FileNodeKind.literals),
    check(
      "file_nodes_head_kind",
      sql`(${t.kind} = 'folder' and ${t.revisionId} is null) or (${t.kind} = 'file' and ${t.revisionId} is not null)`
    ),
    index("file_nodes_parent_idx").on(t.organizationId, t.parentId),
  ]
);

export const documentRevision = pgTable(
  "document_revisions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull(),
    organizationId: text("organization_id").notNull(),
    parentRevisionId: text("parent_revision_id"),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id),
    origin: text("origin").$type<DocumentRevisionOrigin>().notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (t) => [
    unique("document_revisions_document_unique").on(
      t.id,
      t.documentId,
      t.organizationId
    ),
    foreignKey({
      name: "document_revisions_node_fk",
      columns: [t.documentId, t.organizationId],
      foreignColumns: [fileNode.id, fileNode.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "document_revisions_parent_fk",
      columns: [t.parentRevisionId, t.documentId, t.organizationId],
      foreignColumns: [t.id, t.documentId, t.organizationId],
    }),
    oneOf(
      "document_revisions_origin",
      t.origin,
      DocumentRevisionOrigin.literals
    ),
    index("document_revisions_history_idx").on(t.documentId, t.createdAt),
  ]
);

export const documentDraft = pgTable(
  "document_drafts",
  {
    documentId: text("document_id").notNull(),
    organizationId: text("organization_id").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    baseRevisionId: text("base_revision_id").notNull(),
    revisionId: text("revision_id").notNull(),
    generation: integer("generation").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.authorId] }),
    foreignKey({
      name: "document_drafts_node_fk",
      columns: [t.documentId, t.organizationId],
      foreignColumns: [fileNode.id, fileNode.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "document_drafts_revision_fk",
      columns: [t.revisionId, t.documentId, t.organizationId],
      foreignColumns: [
        documentRevision.id,
        documentRevision.documentId,
        documentRevision.organizationId,
      ],
    }),
    foreignKey({
      name: "document_drafts_base_fk",
      columns: [t.baseRevisionId, t.documentId, t.organizationId],
      foreignColumns: [
        documentRevision.id,
        documentRevision.documentId,
        documentRevision.organizationId,
      ],
    }),
    check("document_drafts_generation", sql`${t.generation} > 0`),
  ]
);

export const documentBinding = pgTable(
  "document_bindings",
  {
    documentId: text("document_id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    provider: text("provider").notNull(),
    workspaceId: text("workspace_id").notNull(),
    conversationId: text("conversation_id").references(
      () => chatConversation.id,
      { onDelete: "set null" }
    ),
    remoteWorkspaceId: text("remote_workspace_id").notNull(),
    remoteObjectId: text("remote_object_id").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /* Operations only: when sync last found the source gone; the API never exposes it. */
    unavailableAt: instant("unavailable_at"),
    baseRevisionId: text("base_revision_id"),
    refreshedAt: instant("refreshed_at"),
  },
  (t) => [
    foreignKey({
      name: "document_bindings_node_fk",
      columns: [t.documentId, t.organizationId],
      foreignColumns: [fileNode.id, fileNode.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "document_bindings_base_fk",
      columns: [t.baseRevisionId, t.documentId, t.organizationId],
      foreignColumns: [
        documentRevision.id,
        documentRevision.documentId,
        documentRevision.organizationId,
      ],
    }),
    foreignKey({
      name: "document_bindings_workspace_fk",
      columns: [t.workspaceId, t.organizationId],
      foreignColumns: [chatWorkspace.id, chatWorkspace.organizationId],
    }).onDelete("cascade"),
    index("document_bindings_workspace_idx").on(
      t.workspaceId,
      t.remoteObjectId
    ),
    index("document_bindings_conversation_idx").on(t.conversationId),
    unique("document_bindings_remote_unique").on(
      t.organizationId,
      t.provider,
      t.remoteWorkspaceId,
      t.remoteObjectId
    ),
  ]
);

export const documentSyncOperation = pgTable(
  "document_sync_operations",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull(),
    organizationId: text("organization_id").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    state: text("state").$type<DocumentOperationState>().notNull(),
    baseRevisionId: text("base_revision_id").notNull(),
    revisionId: text("revision_id").notNull(),
    draftGeneration: integer("draft_generation").notNull(),
    bodyWrite: text("body_write")
      .$type<DocumentBodyWrite>()
      .notNull()
      .default("append-only"),
    planKey: text("plan_key"),
    replacedRevisionId: text("replaced_revision_id"),
    nextStep: integer("next_step").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    fence: integer("fence").notNull().default(0),
    leaseUntil: instant("lease_until"),
    retryAt: instant("retry_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (t) => [
    foreignKey({
      name: "document_operations_node_fk",
      columns: [t.documentId, t.organizationId],
      foreignColumns: [fileNode.id, fileNode.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "document_operations_base_fk",
      columns: [t.baseRevisionId, t.documentId, t.organizationId],
      foreignColumns: [
        documentRevision.id,
        documentRevision.documentId,
        documentRevision.organizationId,
      ],
    }),
    foreignKey({
      name: "document_operations_revision_fk",
      columns: [t.revisionId, t.documentId, t.organizationId],
      foreignColumns: [
        documentRevision.id,
        documentRevision.documentId,
        documentRevision.organizationId,
      ],
    }),
    unique("document_operations_idempotency").on(
      t.documentId,
      t.actorId,
      t.idempotencyKey
    ),
    oneOf(
      "document_operations_state",
      t.state,
      DocumentOperationState.literals
    ),
    oneOf(
      "document_operations_body_write",
      t.bodyWrite,
      DocumentBodyWrite.literals
    ),
    index("document_operations_due_idx").on(t.state, t.retryAt),
  ]
);

export const documentAccessConfirmation = pgTable(
  "document_access_confirmations",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => chatWorkspace.id, { onDelete: "cascade" }),
    remoteObjectId: text("remote_object_id").notNull(),
    confirmedAt: instant("confirmed_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.workspaceId, t.remoteObjectId] })]
);
