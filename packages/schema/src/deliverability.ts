import { Record, Schema } from "effect";

export const HealthState = Schema.Literal(
  "good",
  "watch",
  "action",
  "not_enough_data",
  "not_applicable"
);
export type HealthState = typeof HealthState.Type;

export const HealthItemId = Schema.Literal(
  "managed_by_google",
  "spf",
  "dkim",
  "dmarc",
  "bounce_rate",
  "policy_rejections",
  "postmaster"
);
export type HealthItemId = typeof HealthItemId.Type;

export const DnsRecord = Schema.Struct({
  type: Schema.Literal("TXT"),
  host: Schema.String,
  value: Schema.String,
});
export type DnsRecord = typeof DnsRecord.Type;

export const HealthFix = Schema.Struct({
  summary: Schema.String,
  record: Schema.optional(DnsRecord),
});
export type HealthFix = typeof HealthFix.Type;

export const HealthItem = Schema.Struct({
  id: HealthItemId,
  state: HealthState,
  title: Schema.String,
  detail: Schema.String,
  evidence: Schema.String,
  fix: Schema.optional(HealthFix),
});
export type HealthItem = typeof HealthItem.Type;

export const PostmasterSetup = Schema.Union(
  Schema.TaggedStruct("NeedsPermission", { accountId: Schema.String }),
  Schema.TaggedStruct("NotRegistered", { accountId: Schema.String }),
  Schema.TaggedStruct("Verifying", {
    accountId: Schema.String,
    record: DnsRecord,
  }),
  Schema.TaggedStruct("Forbidden", {
    accountId: Schema.String,
    email: Schema.String,
  }),
  Schema.TaggedStruct("Verified", { accountId: Schema.String })
);
export type PostmasterSetup = typeof PostmasterSetup.Type;

export const RampIncrease = Schema.Struct({
  on: Schema.Date,
  perDay: Schema.Number,
});
export type RampIncrease = typeof RampIncrease.Type;

export const RampProgress = Schema.Struct({
  mailbox: Schema.String,
  week: Schema.Number,
  weeks: Schema.Number,
  sentToday: Schema.Number,
  limitToday: Schema.Number,
  held: Schema.Boolean,
  nextIncrease: Schema.optional(RampIncrease),
  endsOn: Schema.Date,
});
export type RampProgress = typeof RampProgress.Type;

export const SuppressedRecipient = Schema.Struct({
  address: Schema.String,
  mailbox: Schema.String,
  suppressedAt: Schema.Date,
});
export type SuppressedRecipient = typeof SuppressedRecipient.Type;

export const DomainHealth = Schema.Struct({
  domain: Schema.String,
  state: HealthState,
  items: Schema.Array(HealthItem),
  ramps: Schema.Array(RampProgress),
  warmUp: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  suppressed: Schema.Array(SuppressedRecipient),
  checkedAt: Schema.Date,
  lastPolicyRejectionAt: Schema.optional(Schema.Date),
  postmaster: Schema.optional(PostmasterSetup),
});
export type DomainHealth = typeof DomainHealth.Type;

export const FailureClass = Schema.Literal("hard", "soft", "policy");
export type FailureClass = typeof FailureClass.Type;

export const DeliveryFailureView = Schema.Struct({
  recipient: Schema.String,
  statusCode: Schema.String,
  class: FailureClass,
  receiver: Schema.String,
  summary: Schema.String,
  reportedAt: Schema.Date,
});
export type DeliveryFailureView = typeof DeliveryFailureView.Type;

export const BlockId = Schema.Literal(
  "recipient_suppressed",
  "recipient_domain_unreachable",
  "sender_auth_failing",
  "send_limit_reached",
  "blocked_attachment",
  "unsafe_link"
);
export type BlockId = typeof BlockId.Type;

export const WarningId = Schema.Literal(
  "recent_policy_rejections",
  "url_shortener",
  "mismatched_link",
  "hidden_text",
  "fake_reply",
  "many_recipients",
  "warm_up_pace",
  "slot_taken"
);
export type WarningId = typeof WarningId.Type;

export const Acknowledgement = Schema.Union(BlockId, WarningId);
export type Acknowledgement = typeof Acknowledgement.Type;

export const acknowledgements = Schema.optional(Schema.Array(Acknowledgement));

export const SendBlock = Schema.Struct({
  id: BlockId,
  message: Schema.String,
  overridable: Schema.Boolean,
});
export type SendBlock = typeof SendBlock.Type;

export const SendWarning = Schema.Struct({
  id: WarningId,
  message: Schema.String,
});
export type SendWarning = typeof SendWarning.Type;

export const SendVerdict = Schema.Struct({
  blocks: Schema.Array(SendBlock),
  warnings: Schema.Array(SendWarning),
});
export type SendVerdict = typeof SendVerdict.Type;

export const Capability = Schema.Literal(
  "mail",
  "postmaster",
  "calendar",
  "contacts"
);
export type Capability = typeof Capability.Type;

const IDENTITY_SCOPES = ["openid", "email", "profile"] as const;

const CAPABILITY_SCOPES: Record<Capability, readonly string[]> = {
  mail: ["https://www.googleapis.com/auth/gmail.modify"],
  postmaster: [
    "https://www.googleapis.com/auth/postmaster.domain",
    "https://www.googleapis.com/auth/postmaster.traffic.readonly",
  ],
  calendar: [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
  ],
  contacts: [
    "https://www.googleapis.com/auth/contacts.readonly",
    "https://www.googleapis.com/auth/contacts.other.readonly",
  ],
};

const SCOPE_SEPARATOR = /[\s,]+/;

export const scopesFor = (
  capabilities: readonly Capability[]
): readonly string[] => [
  ...new Set([
    ...IDENTITY_SCOPES,
    ...capabilities.flatMap((capability) => CAPABILITY_SCOPES[capability]),
  ]),
];

export const GrantState = Schema.Literal("granted", "partial", "missing");
export type GrantState = typeof GrantState.Type;

export const grantState = (
  scope: string | null,
  capability: Capability
): GrantState => {
  const granted = new Set((scope ?? "").split(SCOPE_SEPARATOR));
  const needed = CAPABILITY_SCOPES[capability];
  const held = needed.filter((required) => granted.has(required)).length;
  if (held === needed.length) {
    return "granted";
  }
  return held === 0 ? "missing" : "partial";
};

export const grantsOf = (
  scope: string | null
): Record<Capability, GrantState> =>
  Record.map(CAPABILITY_SCOPES, (_, capability) =>
    grantState(scope, capability)
  );

export const hasCapability = (
  scope: string | null,
  capability: Capability
): boolean => grantState(scope, capability) === "granted";

export const URL_SHORTENER_HOSTS: ReadonlySet<string> = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
  "shorturl.at",
  "tiny.cc",
  "rb.gy",
  "t.ly",
  "bl.ink",
]);
