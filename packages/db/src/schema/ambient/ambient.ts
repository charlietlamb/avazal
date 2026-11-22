import {
  FeedbackKind,
  LabelSource,
  MessageSource,
  MessageType,
} from "@avazal/schema/ambient/classification";
import {
  foreignKey,
  index,
  integer,
  type PgColumn,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import { trigger } from "../agents/coding-agents";
import { organization } from "../auth/organizations";
import { instant, oneOf, organizationId } from "../columns";

const inOrganization = (name: string, column: PgColumn) =>
  foreignKey({
    name,
    columns: [column],
    foreignColumns: [organization.id],
  }).onDelete("cascade");

export const ambientLabel = pgTable(
  "ambient_labels",
  {
    messageSource: text("message_source").notNull(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationId(),
    threadId: text("thread_id"),
    type: text("type").notNull(),
    typeP: real("type_p").notNull(),
    incidentP: real("incident_p"),
    asksActionP: real("asks_action_p"),
    source: text("source").notNull(),
    model: text("model"),
    policyVersion: integer("policy_version").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.messageSource, table.conversationId, table.messageId],
    }),
    inOrganization("ambient_labels_organization_fk", table.organizationId),
    index("ambient_labels_created_idx").on(
      table.organizationId,
      table.createdAt.desc()
    ),
    oneOf(
      "ambient_labels_message_source_check",
      table.messageSource,
      MessageSource.literals
    ),
    oneOf("ambient_labels_type_check", table.type, MessageType.literals),
    oneOf("ambient_labels_source_check", table.source, LabelSource.literals),
  ]
);

export const triggerMatch = pgTable(
  "trigger_matches",
  {
    triggerId: text("trigger_id").notNull(),
    messageSource: text("message_source").notNull(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationId(),
    threadId: text("thread_id"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.triggerId,
        table.messageSource,
        table.conversationId,
        table.messageId,
      ],
    }),
    foreignKey({
      name: "trigger_matches_trigger_fk",
      columns: [table.triggerId],
      foreignColumns: [trigger.id],
    }).onDelete("cascade"),
    index("trigger_matches_created_idx").on(
      table.organizationId,
      table.createdAt.desc()
    ),
    oneOf(
      "trigger_matches_message_source_check",
      table.messageSource,
      MessageSource.literals
    ),
  ]
);

export const ambientFeedback = pgTable(
  "ambient_feedback",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    messageSource: text("message_source").notNull(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    userId: text("user_id").notNull(),
    triggerId: text("trigger_id"),
    linkId: text("link_id"),
    kind: text("kind").notNull(),
    value: text("value"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    inOrganization("ambient_feedback_organization_fk", table.organizationId),
    foreignKey({
      name: "ambient_feedback_trigger_fk",
      columns: [table.triggerId],
      foreignColumns: [trigger.id],
    }).onDelete("cascade"),
    index("ambient_feedback_kind_idx").on(
      table.organizationId,
      table.kind,
      table.createdAt
    ),
    index("ambient_feedback_trigger_idx").on(table.triggerId),
    oneOf(
      "ambient_feedback_message_source_check",
      table.messageSource,
      MessageSource.literals
    ),
    oneOf("ambient_feedback_kind_check", table.kind, FeedbackKind.literals),
  ]
);
