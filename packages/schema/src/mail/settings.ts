import { Schema } from "effect";
import { Capability, GrantState } from "../providers/capability";
import { MailAccountWireId } from "./wire-ids";

export const MailboxConnection = Schema.Struct({
  providerId: Schema.String.annotations({
    description: "The provider connection behind the mailbox.",
  }),
  accountId: Schema.String.annotations({
    description: "The account at the provider, such as a Google account id.",
  }),
});
export type MailboxConnection = typeof MailboxConnection.Type;

export const ConnectedMailbox = Schema.Struct({
  id: MailAccountWireId.annotations({
    description:
      "A connected mailbox, the accountId mail operations take. From mailboxes_list.",
  }),
  email: Schema.NullOr(Schema.String),
  provider: Schema.String,
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
  connection: Schema.NullOr(MailboxConnection),
  grants: Schema.Record({ key: Capability, value: GrantState }),
});
export type ConnectedMailbox = typeof ConnectedMailbox.Type;

export const PermissionRequest = Schema.Struct({
  accountId: Schema.optional(MailAccountWireId),
  capability: Capability,
});
export type PermissionRequest = typeof PermissionRequest.Type;
