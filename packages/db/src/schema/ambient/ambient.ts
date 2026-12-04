import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { bytea } from "@avazal/db-client/columns";
import {
  FeedbackKind,
  LabelSource,
  MessageSource,
  MessageType,
} from "@avazal/schema/ambient/classification";
import { LinkBasis, LinkKind } from "@avazal/schema/ambient/links";
import { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import { SkipReason } from "@avazal/schema/ambient/triggers/skip";
import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  jsonb,
  type PgColumn,
  pgTable,
  primaryKey,
  real,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { trigger } from "../agents/coding-agents";
import { organizationId } from "../columns";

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
    answers: jsonb("answers").$type<unknown>(),
    textHmac: bytea("text_hmac"),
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
    sensitivity: text("sensitivity"),
    typeP: real("type_p"),
    aboutP: real("about_p"),
    createdAt: instant("created_at").notNull(),
    queuedAt: instant("queued_at"),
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
    index("trigger_matches_unqueued_idx")
      .on(table.createdAt)
      .where(
        sql`${table.queuedAt} is null and ${table.messageSource} = 'chat'`
      ),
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
    oneOf(
      "trigger_matches_sensitivity_check",
      table.sensitivity,
      TriggerSensitivity.literals
    ),
  ]
);

export const triggerSkip = pgTable(
  "trigger_skips",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    triggerId: text("trigger_id").notNull(),
    reason: text("reason").notNull(),
    fired: jsonb("fired").$type<unknown>().notNull(),
    wouldFireAt: text("would_fire_at"),
    at: instant("at").notNull(),
  },
  (table) => [
    foreignKey({
      name: "trigger_skips_trigger_fk",
      columns: [table.triggerId],
      foreignColumns: [trigger.id],
    }).onDelete("cascade"),
    index("trigger_skips_trigger_idx").on(
      table.organizationId,
      table.triggerId,
      table.at.desc()
    ),
    oneOf("trigger_skips_reason_check", table.reason, SkipReason.literals),
    oneOf(
      "trigger_skips_would_fire_at_check",
      table.wouldFireAt,
      TriggerSensitivity.literals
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

export const brainLink = pgTable(
  "brain_links",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    fromKey: text("from_key").notNull(),
    toKey: text("to_key").notNull(),
    fromRef: jsonb("from_ref").$type<unknown>().notNull(),
    toRef: jsonb("to_ref").$type<unknown>().notNull(),
    kind: text("kind").notNull(),
    basis: text("basis").notNull(),
    confidence: real("confidence"),
    policyVersion: integer("policy_version").notNull(),
    createdBy: text("created_by"),
    createdAt: instant("created_at").notNull(),
    undoneAt: instant("undone_at"),
    undoneBy: text("undone_by"),
  },
  (table) => [
    inOrganization("brain_links_organization_fk", table.organizationId),
    unique("brain_links_pair_unique").on(
      table.organizationId,
      table.fromKey,
      table.toKey,
      table.kind
    ),
    index("brain_links_to_idx").on(table.organizationId, table.toKey),
    oneOf("brain_links_kind_check", table.kind, LinkKind.literals),
    oneOf("brain_links_basis_check", table.basis, LinkBasis.literals),
  ]
);

export const ambientReceipt = pgTable(
  "ambient_receipts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    runId: text("run_id"),
    stepKey: text("step_key").notNull(),
    actorId: text("actor_id").notNull(),
    recipientId: text("recipient_id"),
    effect: jsonb("effect").$type<unknown>().notNull(),
    subjectKey: text("subject_key").notNull(),
    targetRef: jsonb("target_ref").$type<unknown>().notNull(),
    createdAt: instant("created_at").notNull(),
    undoneAt: instant("undone_at"),
    undoneBy: text("undone_by"),
  },
  (table) => [
    inOrganization("ambient_receipts_organization_fk", table.organizationId),
    unique("ambient_receipts_step_unique").on(
      table.organizationId,
      table.stepKey
    ),
    index("ambient_receipts_subject_idx").on(
      table.organizationId,
      table.subjectKey
    ),
    index("ambient_receipts_recipient_idx").on(
      table.recipientId,
      table.createdAt
    ),
  ]
);
