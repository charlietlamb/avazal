import { Schema } from "effect";

export const AuditActor = Schema.Union(
  Schema.TaggedStruct("Member", { userId: Schema.String }),
  Schema.TaggedStruct("System", { source: Schema.Literal("database") })
);

const resource = { resourceId: Schema.String };
const owned = { ...resource, userId: Schema.String };
const membership = { ...owned, role: Schema.String };
const connection = {
  ...owned,
  provider: Schema.Literal("mail", "chat"),
  status: Schema.String,
};

export const AuditEvent = Schema.Union(
  Schema.TaggedStruct("MemberJoined", membership),
  Schema.TaggedStruct("MemberRemoved", membership),
  Schema.TaggedStruct("RoleChanged", {
    ...membership,
    previousRole: Schema.String,
  }),
  Schema.TaggedStruct("InvitationCreated", resource),
  Schema.TaggedStruct("InvitationDeleted", resource),
  Schema.TaggedStruct("InvitationChanged", {
    ...resource,
    status: Schema.String,
  }),
  Schema.TaggedStruct("SessionCreated", owned),
  Schema.TaggedStruct("SessionActivated", owned),
  Schema.TaggedStruct("SessionDeactivated", owned),
  Schema.TaggedStruct("SessionDeleted", owned),
  Schema.TaggedStruct("KeyCreated", owned),
  Schema.TaggedStruct("KeyChanged", owned),
  Schema.TaggedStruct("KeyRevoked", owned),
  Schema.TaggedStruct("ConnectionCreated", connection),
  Schema.TaggedStruct("ConnectionChanged", connection),
  Schema.TaggedStruct("ConnectionDeleted", connection),
  Schema.TaggedStruct("MailSent", { ...owned, accountId: Schema.String }),
  Schema.TaggedStruct("AutoJoinChanged", {
    ...resource,
    enabled: Schema.Boolean,
  }),
  Schema.TaggedStruct("OrganizationDeleted", resource)
);

export const AuditKind = Schema.Literal(
  "MemberJoined",
  "MemberRemoved",
  "RoleChanged",
  "InvitationCreated",
  "InvitationDeleted",
  "InvitationChanged",
  "SessionCreated",
  "SessionActivated",
  "SessionDeactivated",
  "SessionDeleted",
  "KeyCreated",
  "KeyChanged",
  "KeyRevoked",
  "ConnectionCreated",
  "ConnectionChanged",
  "ConnectionDeleted",
  "MailSent",
  "AutoJoinChanged",
  "OrganizationDeleted"
);

export const AuditEntry = Schema.Struct({
  id: Schema.String,
  at: Schema.Date,
  actor: AuditActor,
  event: AuditEvent,
});

export type AuditEntry = typeof AuditEntry.Type;
