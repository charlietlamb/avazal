import { Schema } from "effect";
import { Capability, GrantState } from "../providers/capability";

export const MailboxConnection = Schema.Struct({
  providerId: Schema.String,
  accountId: Schema.String,
});
export type MailboxConnection = typeof MailboxConnection.Type;

export const ConnectedMailbox = Schema.Struct({
  id: Schema.String,
  email: Schema.NullOr(Schema.String),
  provider: Schema.String,
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
  connection: Schema.NullOr(MailboxConnection),
  grants: Schema.Record({ key: Capability, value: GrantState }),
});
export type ConnectedMailbox = typeof ConnectedMailbox.Type;

export const PermissionRequest = Schema.Struct({
  accountId: Schema.optional(Schema.String),
  capability: Capability,
});
export type PermissionRequest = typeof PermissionRequest.Type;
