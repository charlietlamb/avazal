import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { describedId, PrefixedId } from "../ids/prefixed-id";
import { Attachment, ReceivedAttachment } from "./content/attachment";
import { HeldReason, OutboxId, OutboxStatus } from "./sending/outbox";
import {
  EmailAddress,
  RecipientInput,
  RecipientLine,
} from "./sending/recipient";
import {
  MailAccountWireId,
  MailMessageWireId,
  MailThreadWireId,
} from "./wire-ids";

export const Tab = Schema.Literal("needs_reply", "updates", "other");
export type Tab = typeof Tab.Type;

export const InboxTab = Schema.Literal("all", ...Tab.literals);
export type InboxTab = typeof InboxTab.Type;

export const ClassificationSource = Schema.Literal("rule", "jev", "fallback");
export type ClassificationSource = typeof ClassificationSource.Type;

export const ThreadAction = Schema.Literal(
  "markRead",
  "markUnread",
  "archive",
  "unarchive"
);
export type ThreadAction = typeof ThreadAction.Type;

export const ThreadActionRequest = Schema.Struct({ action: ThreadAction });
export type ThreadActionRequest = typeof ThreadActionRequest.Type;

export class Classification extends Schema.Class<Classification>(
  "Classification"
)({
  messageId: Schema.String,
  tab: Tab,
  source: ClassificationSource,
  fromPerson: Schema.NullOr(Probability),
  needsReply: Schema.NullOr(Probability),
}) {}

export const DraftId = PrefixedId(
  "mdrf_",
  "DraftId",
  "Reply draft on a mail thread"
);
export type DraftId = typeof DraftId.Type;

export const Gap = Schema.Struct({
  id: describedId(
    Schema.Int.pipe(Schema.positive()),
    "Numbers a gap the draft left for you to fill, matching its {{gap:id}} token."
  ),
  label: Schema.String.pipe(Schema.nonEmptyString(), Schema.maxLength(60)),
  question: describedId(
    Schema.String.pipe(Schema.nonEmptyString()),
    "What to ask the person to fill the gap."
  ),
});
export type Gap = typeof Gap.Type;

export const GAP_TOKEN = /\{\{gap:(\d+)\}\}/g;

export const gapToken = (id: number) => `{{gap:${id}}}`;

export const gapTokenIds = (body: string): readonly number[] =>
  [...body.matchAll(GAP_TOKEN)].map((match) => Number(match[1]));

const GREETING = /^(hi|hey|hello|dear)\b[^.!?]*,$/i;
const PREVIEW_LENGTH = 120;

export const draftPreview = (body: string) =>
  (
    body
      .split("\n")
      .map((line) => line.replace(GAP_TOKEN, "…").trim())
      .find((line) => line.length > 0 && !GREETING.test(line)) ?? ""
  ).slice(0, PREVIEW_LENGTH);

const gapsMatchTokens = (draft: {
  readonly body: string;
  readonly gaps: readonly Gap[];
}) => {
  const tokens = new Set(gapTokenIds(draft.body));
  const gaps = new Set(draft.gaps.map((gap) => gap.id));
  return (
    gaps.size === draft.gaps.length &&
    tokens.size === gaps.size &&
    [...tokens].every((id) => gaps.has(id))
  );
};

export const Draft = Schema.Struct({
  body: describedId(
    Schema.String.pipe(Schema.nonEmptyString()),
    "The drafted reply, with a {{gap:id}} token wherever it needs something only you know."
  ),
  gaps: Schema.Array(Gap),
}).pipe(
  Schema.filter(gapsMatchTokens, {
    identifier: "Draft",
    message: () =>
      "every {{gap:N}} token in body needs exactly one gap with id N, and every gap needs a token",
  })
);
export type Draft = typeof Draft.Type;

export const DraftBefore = Schema.Struct({
  messageId: Schema.String.annotations({
    description: "The latest email in the thread when the draft was written.",
  }),
  from: Schema.String,
  at: Schema.Date,
});
export type DraftBefore = typeof DraftBefore.Type;

export const DraftStatus = Schema.Union(
  Schema.TaggedStruct("Ready", { draft: Draft }),
  Schema.TaggedStruct("Stale", { draft: Draft, before: DraftBefore }),
  Schema.TaggedStruct("Sent", { edited: Schema.Boolean }),
  Schema.TaggedStruct("Discarded", {}),
  Schema.TaggedStruct("Superseded", {}),
  Schema.TaggedStruct("Failed", { reason: Schema.String })
);
export type DraftStatus = typeof DraftStatus.Type;

export const DraftStatusTag = Schema.Literal(
  "Ready",
  "Stale",
  "Sent",
  "Discarded",
  "Superseded",
  "Failed"
);
export type DraftStatusTag = typeof DraftStatusTag.Type;

export const ThreadDraftSummary = Schema.Struct({
  id: DraftId,
  status: DraftStatusTag,
  gaps: Schema.Number,
  preview: Schema.optionalWith(Schema.String, { default: () => "" }),
});
export type ThreadDraftSummary = typeof ThreadDraftSummary.Type;

export const DraftRecipients = Schema.Struct({
  to: Schema.Array(RecipientLine),
  cc: Schema.Array(RecipientLine),
});
export type DraftRecipients = typeof DraftRecipients.Type;

export const ReplyRecipients = Schema.Struct({
  to: Schema.Array(RecipientLine).pipe(Schema.minItems(1)),
  cc: Schema.Array(RecipientLine),
});

export const LiveSend = Schema.Struct({
  outboxId: OutboxId,
  status: OutboxStatus,
  sendAt: Schema.Date,
});
export type LiveSend = typeof LiveSend.Type;

export const ProposedSlot = Schema.Struct({
  start: Schema.Date,
  end: Schema.Date,
  label: Schema.String,
});
export type ProposedSlot = typeof ProposedSlot.Type;

export const DraftTimes = Schema.Struct({
  slots: Schema.Array(ProposedSlot),
  taken: Schema.Array(ProposedSlot),
});
export type DraftTimes = typeof DraftTimes.Type;

export const MeetingAcceptance = Schema.Struct({
  messageId: Schema.String.annotations({
    description: "The email that asked for the meeting.",
  }),
  by: Schema.String,
  slot: ProposedSlot,
  attendees: Schema.Array(Schema.String),
  conflict: Schema.Boolean,
});
export type MeetingAcceptance = typeof MeetingAcceptance.Type;

export const ThreadDraft = Schema.Struct({
  id: DraftId,
  status: DraftStatus,
  sending: Schema.optional(LiveSend),
  heldSend: Schema.optionalWith(Schema.NullOr(HeldReason), {
    default: () => null,
  }),
  editedBody: Schema.NullOr(Schema.String),
  regenerationFailedAt: Schema.NullOr(Schema.Date),
  signature: Schema.NullOr(Schema.String),
  recipients: DraftRecipients,
  attachments: Schema.optionalWith(Schema.Array(Attachment), {
    default: () => [],
  }),
  times: Schema.optionalWith(Schema.NullOr(DraftTimes), {
    default: () => null,
  }),
  acceptance: Schema.optionalWith(Schema.NullOr(MeetingAcceptance), {
    default: () => null,
  }),
});
export type ThreadDraft = typeof ThreadDraft.Type;

export const AI_INSTRUCTIONS_MAX = 2000;

export const AiSettings = Schema.Struct({
  draftsEnabled: Schema.Boolean,
  instructions: Schema.String.pipe(Schema.maxLength(AI_INSTRUCTIONS_MAX)),
});
export type AiSettings = typeof AiSettings.Type;

export const DraftEditRequest = Schema.Struct({
  body: Schema.String,
  attachments: Schema.optional(Schema.Array(Attachment)),
  recipients: Schema.optional(DraftRecipients),
});
export type DraftEditRequest = typeof DraftEditRequest.Type;

export const ReplyRequest = Schema.Struct({
  draftId: DraftId,
  body: describedId(
    Schema.String.pipe(Schema.nonEmptyString()),
    "The reply to send, as plain text. Fill or remove every {{gap:id}} token first."
  ),
  recipients: ReplyRecipients,
  gapValues: Schema.Record({ key: Schema.String, value: Schema.String }),
  sendAt: Schema.optional(Schema.Date),
  attachments: Schema.optional(Schema.Array(Attachment)),
});
export type ReplyRequest = typeof ReplyRequest.Type;

export const ThreadRow = Schema.Struct({
  id: MailThreadWireId.annotations({
    description:
      "An email thread, the threadId threads_get and threads_reply take. From threads_list.",
  }),
  accountId: MailAccountWireId.annotations({
    description: "A connected mailbox, the id from mailboxes_list.",
  }),
  subject: Schema.String,
  snippet: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
  unread: Schema.Boolean,
  lastMessageAt: Schema.Date,
  messageCount: Schema.Number,
  tab: Tab,
  draft: Schema.optional(ThreadDraftSummary),
  sorting: Schema.optional(Schema.Literal(true)),
});
export type ThreadRow = typeof ThreadRow.Type;

export const TabCounts = Schema.Struct({
  needs_reply: Schema.Number,
  updates: Schema.Number,
  other: Schema.Number,
});
export type TabCounts = typeof TabCounts.Type;

export const ThreadMessage = Schema.Struct({
  id: MailMessageWireId.annotations({
    description:
      "An email in a thread, the messageId threads_forward and attachments_get take. From threads_get.",
  }),
  from: Schema.String,
  fromEmail: Schema.String,
  to: Schema.String,
  cc: Schema.String,
  sentAt: Schema.Date,
  text: Schema.String,
  html: Schema.NullOr(Schema.String),
  fromOwner: Schema.Boolean,
  attachments: Schema.optionalWith(Schema.Array(ReceivedAttachment), {
    default: () => [],
  }),
});
export type ThreadMessage = typeof ThreadMessage.Type;

export const ThreadDetail = Schema.Struct({
  thread: ThreadRow,
  messages: Schema.Array(ThreadMessage),
  draft: Schema.NullOr(ThreadDraft),
});
export type ThreadDetail = typeof ThreadDetail.Type;

export const Folder = Schema.Literal("drafts", "sent");
export type Folder = typeof Folder.Type;

export const ComposeDraftId = PrefixedId(
  "mcmp_",
  "ComposeDraftId",
  "New-message draft"
);
export type ComposeDraftId = typeof ComposeDraftId.Type;

export const ComposeFields = Schema.Struct({
  from: Schema.optionalWith(Schema.NullOr(EmailAddress), {
    default: () => null,
  }),
  to: Schema.Array(RecipientInput),
  cc: Schema.Array(RecipientInput),
  bcc: Schema.Array(RecipientInput),
  subject: Schema.String.pipe(Schema.maxLength(998)),
  body: Schema.String,
  attachments: Schema.optionalWith(Schema.Array(Attachment), {
    default: () => [],
  }),
});
export type ComposeFields = typeof ComposeFields.Type;

export const ComposeCreate = Schema.Struct({
  accountId: Schema.optional(
    Schema.String.annotations({
      description:
        "The mailbox to send from, an id from mailboxes_list. Defaults to your primary mailbox.",
    })
  ),
  ...ComposeFields.fields,
});
export type ComposeCreate = typeof ComposeCreate.Type;

export class ComposeDraft extends Schema.Class<ComposeDraft>("ComposeDraft")(
  {
    id: ComposeDraftId,
    accountId: Schema.String.annotations({
      description:
        "The mailbox the draft sends from, an id from mailboxes_list.",
    }),
    ...ComposeFields.fields,
    updatedAt: Schema.Date,
  },
  [undefined, { identifier: "ComposeDraft" }]
) {}
