import {
  LabelSource,
  MessageSource,
  MessageType,
} from "@avazal/schema/ambient/classification";
import { FeedbackKind } from "@avazal/schema/ambient/feedback";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { instant, oneOf } from "../columns";

const organizationRef = () =>
  text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export const ambientLabel = pgTable(
  "ambient_labels",
  {
    source: text("source").$type<typeof MessageSource.Type>().notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationRef(),
    type: text("type").$type<typeof MessageType.Type>().notNull(),
    typeP: real("type_p").notNull(),
    incidentP: real("incident_p"),
    asksActionP: real("asks_action_p"),
    labelSource: text("label_source")
      .$type<typeof LabelSource.Type>()
      .notNull(),
    model: text("model"),
    policyVersion: integer("policy_version").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.messageId] }),
    index("ambient_labels_organization_created_idx").on(
      table.organizationId,
      table.createdAt.desc()
    ),
    oneOf("ambient_labels_source_check", table.source, MessageSource.literals),
    oneOf("ambient_labels_type_check", table.type, MessageType.literals),
    oneOf(
      "ambient_labels_label_source_check",
      table.labelSource,
      LabelSource.literals
    ),
  ]
);

export const ambientFeedback = pgTable(
  "ambient_feedback",
  {
    id: text("id").primaryKey(),
    organizationId: organizationRef(),
    source: text("source").$type<typeof MessageSource.Type>().notNull(),
    messageId: text("message_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    linkId: text("link_id"),
    kind: text("kind").$type<typeof FeedbackKind.Type>().notNull(),
    value: text("value"),
    at: instant("at").notNull(),
  },
  (table) => [
    index("ambient_feedback_message_idx").on(table.source, table.messageId),
    index("ambient_feedback_organization_at_idx").on(
      table.organizationId,
      table.at.desc()
    ),
    oneOf(
      "ambient_feedback_source_check",
      table.source,
      MessageSource.literals
    ),
    oneOf("ambient_feedback_kind_check", table.kind, FeedbackKind.literals),
  ]
);
