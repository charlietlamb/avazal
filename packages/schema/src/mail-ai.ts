import { Schema } from "effect";

export const Probability = Schema.Number.pipe(
  Schema.between(0, 1),
  Schema.brand("Probability")
);
export type Probability = typeof Probability.Type;

export const Tab = Schema.Literal("needs_reply", "waiting", "updates", "other");
export type Tab = typeof Tab.Type;

export const StoredTab = Schema.Literal("needs_reply", "updates", "other");
export type StoredTab = typeof StoredTab.Type;

export const ClassificationSource = Schema.Literal("override", "rule", "jev");
export type ClassificationSource = typeof ClassificationSource.Type;

export const SenderOverride = Schema.Union(
  Schema.TaggedStruct("Move", { tab: StoredTab }),
  Schema.TaggedStruct("SkipInbox", {})
);
export type SenderOverride = typeof SenderOverride.Type;

export const SmartLabelId = Schema.TemplateLiteral("slbl_", Schema.String).pipe(
  Schema.brand("SmartLabelId")
);
export type SmartLabelId = typeof SmartLabelId.Type;

export const LabelColor = Schema.Literal(
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "violet",
  "pink"
);
export type LabelColor = typeof LabelColor.Type;

export const MAX_SMART_LABELS = 10;

const LabelName = Schema.Trim.pipe(
  Schema.nonEmptyString(),
  Schema.maxLength(32)
);
const LabelDescription = Schema.Trim.pipe(
  Schema.nonEmptyString(),
  Schema.maxLength(500)
);

export const SmartLabelInput = Schema.Struct({
  name: LabelName,
  description: LabelDescription,
  color: LabelColor,
});
export type SmartLabelInput = typeof SmartLabelInput.Type;

export class SmartLabel extends Schema.Class<SmartLabel>("SmartLabel")({
  id: SmartLabelId,
  ...SmartLabelInput.fields,
}) {}

export const LabelProbability = Schema.Struct({
  labelId: SmartLabelId,
  probability: Probability,
});
export type LabelProbability = typeof LabelProbability.Type;

export const LabelPreviewMatch = Schema.Struct({
  messageId: Schema.String,
  threadId: Schema.String,
  subject: Schema.String,
  from: Schema.String,
  probability: Probability,
});
export type LabelPreviewMatch = typeof LabelPreviewMatch.Type;

export const LabelPreview = Schema.Struct({
  scanned: Schema.Number,
  matches: Schema.Array(LabelPreviewMatch),
});
export type LabelPreview = typeof LabelPreview.Type;

export const LabelOverrideMode = Schema.Literal("always", "never");
export type LabelOverrideMode = typeof LabelOverrideMode.Type;

export const SenderLabelOverride = Schema.Struct({
  labelId: SmartLabelId,
  mode: LabelOverrideMode,
});
export type SenderLabelOverride = typeof SenderLabelOverride.Type;

export const ThreadLabelRequest = Schema.Struct({
  apply: Schema.NullOr(Schema.Boolean),
});
export type ThreadLabelRequest = typeof ThreadLabelRequest.Type;

export class Classification extends Schema.Class<Classification>(
  "Classification"
)({
  messageId: Schema.String,
  tab: StoredTab,
  source: ClassificationSource,
  fromPerson: Schema.NullOr(Probability),
  needsReply: Schema.NullOr(Probability),
  labels: Schema.Array(LabelProbability),
}) {}

export const Waiting = Schema.Struct({
  since: Schema.Date,
  typicalReplyHours: Schema.NullOr(Schema.Number),
});
export type Waiting = typeof Waiting.Type;

export const ThreadRow = Schema.Struct({
  id: Schema.String,
  accountId: Schema.String,
  subject: Schema.String,
  snippet: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
  unread: Schema.Boolean,
  lastMessageAt: Schema.Date,
  tab: Tab,
  labels: Schema.Array(SmartLabelId),
  waiting: Schema.optional(Waiting),
});
export type ThreadRow = typeof ThreadRow.Type;

export const TabCounts = Schema.Struct({
  needs_reply: Schema.Number,
  waiting: Schema.Number,
  updates: Schema.Number,
  other: Schema.Number,
});
export type TabCounts = typeof TabCounts.Type;

export const ThreadMessage = Schema.Struct({
  id: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
  to: Schema.String,
  cc: Schema.String,
  sentAt: Schema.Date,
  text: Schema.String,
  fromOwner: Schema.Boolean,
});
export type ThreadMessage = typeof ThreadMessage.Type;

export const ThreadSender = Schema.Struct({
  email: Schema.String,
  override: Schema.NullOr(SenderOverride),
  labelOverrides: Schema.Array(SenderLabelOverride),
});
export type ThreadSender = typeof ThreadSender.Type;

export const ThreadDetail = Schema.Struct({
  thread: ThreadRow,
  sender: ThreadSender,
  messages: Schema.Array(ThreadMessage),
});
export type ThreadDetail = typeof ThreadDetail.Type;

export const SenderOverrideRequest = Schema.Struct({
  accountId: Schema.String,
  override: Schema.NullOr(SenderOverride),
});
export type SenderOverrideRequest = typeof SenderOverrideRequest.Type;
