import { Schema } from "effect";

const GrantBoundary = Schema.Struct({
  mailboxId: Schema.NonEmptyTrimmedString,
  userId: Schema.NonEmptyTrimmedString,
  oauthId: Schema.NonEmptyTrimmedString,
  email: Schema.NonEmptyTrimmedString,
  grantGeneration: Schema.UUID,
  historyId: Schema.String.pipe(Schema.pattern(/^[1-9][0-9]{0,19}$/)),
  notBefore: Schema.String,
});
const credentialVersion = Schema.UUID;

export const GmailBoundary = Schema.Struct({
  ...GrantBoundary.fields,
  credentialVersion,
});
export type GmailBoundary = typeof GmailBoundary.Type;

export const GmailArm = Schema.Struct({
  ...GrantBoundary.fields,
  sourceId: Schema.NonEmptyTrimmedString,
  visibilitySeq: Schema.NonEmptyTrimmedString,
});
export type GmailArm = typeof GmailArm.Type;

export const PinnedGmailArm = Schema.Struct({
  ...GmailArm.fields,
  credentialVersion,
});
export type PinnedGmailArm = typeof PinnedGmailArm.Type;
