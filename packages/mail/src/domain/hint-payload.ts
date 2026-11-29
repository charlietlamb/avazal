import { ShareableRef } from "@avazal/schema/access/object-ref";
import { Schema } from "effect";

const CalendarHint = Schema.Struct({
  kind: Schema.Literal("calendar"),
  accountId: Schema.String,
  organizationId: Schema.String,
  userId: Schema.String,
});

const ContactsHint = Schema.Struct({
  kind: Schema.Literal("contacts"),
  organizationId: Schema.String,
  userId: Schema.String,
});

const SharedHint = Schema.Struct({
  kind: Schema.Literal("shared"),
  organizationId: Schema.String,
  userIds: Schema.NullOr(Schema.Array(Schema.String)),
  ref: ShareableRef,
});
export type SharedHint = typeof SharedHint.Type;

const AccountHint = Schema.Struct({
  accountId: Schema.String,
  organizationId: Schema.String,
  userId: Schema.String,
  seq: Schema.Number,
});

export const HintPayload = Schema.Union(
  CalendarHint,
  ContactsHint,
  SharedHint,
  AccountHint
);
export type HintPayload = typeof HintPayload.Type;

const HintJson = Schema.parseJson(HintPayload);

export const decodeHintPayload = Schema.decodeUnknownOption(HintJson);
export const encodeHintPayload = Schema.encodeSync(HintJson);

/* The NOTIFY query stamps userId from mail_account, so account hints are encoded without it. */
export const UnstampedAccountHint = Schema.Union(
  CalendarHint.pipe(Schema.omit("userId")),
  AccountHint.pipe(Schema.omit("userId"))
);
export type UnstampedAccountHint = typeof UnstampedAccountHint.Type;

export const encodeUnstampedAccountHint = Schema.encodeSync(
  Schema.parseJson(UnstampedAccountHint)
);
