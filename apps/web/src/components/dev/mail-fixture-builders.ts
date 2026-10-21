import {
  draftPreview,
  gapTokenIds,
  type SmartLabelId,
  type ThreadDetail,
  type ThreadDraft,
  type ThreadDraftSummary,
  type ThreadMessage,
  type ThreadRow,
} from "@avazal/schema/mail-ai";

export const FIXTURE_NOW = new Date(2026, 9, 19, 10, 15);
export const ACCOUNT_ID = "macc_charlie";
export const OWNER = "Charlie Lamb <charlie@avazal.com>";

export const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

const ANGLE_EMAIL = /<([^>]+)>/;

const emailOf = (address: string) => ANGLE_EMAIL.exec(address)?.[1] ?? address;

interface MessageInput {
  readonly cc?: string;
  readonly from: string;
  readonly sentAt: Date;
  readonly text: string;
  readonly to: string;
}

export const message = (
  id: string,
  { from, to, cc = "", sentAt, text }: MessageInput
): ThreadMessage => ({
  id,
  from,
  fromEmail: emailOf(from),
  to,
  cc,
  sentAt,
  text,
  html: null,
  fromOwner: from === OWNER,
  deliveryFailures: [],
  attachments: [],
});

const draftBody = (draft: ThreadDraft) => {
  const { status } = draft;
  return status._tag === "Ready" || status._tag === "Stale"
    ? (draft.editedBody ?? status.draft.body)
    : "";
};

export const draftSummary = (
  draft: ThreadDraft | null
): { readonly draft?: ThreadDraftSummary } =>
  draft
    ? {
        draft: {
          id: draft.id,
          status: draft.status._tag,
          gaps: gapTokenIds(draftBody(draft)).length,
          preview: draftPreview(draftBody(draft)),
        },
      }
    : {};

interface ThreadInput {
  readonly draft?: ThreadDraft | null;
  readonly from: string;
  readonly labelOverrides?: ThreadDetail["sender"]["labelOverrides"];
  readonly labels?: readonly SmartLabelId[];
  readonly messages: readonly ThreadMessage[];
  readonly override?: ThreadDetail["sender"]["override"];
  readonly subject: string;
  readonly tab: ThreadRow["tab"];
  readonly unread?: boolean;
  readonly waiting?: ThreadRow["waiting"];
}

const snippetOf = (messages: readonly ThreadMessage[]) =>
  (messages.at(-1)?.text ?? "").split("\n")[0]?.slice(0, 120) ?? "";

export const thread = (
  id: string,
  {
    draft = null,
    from,
    labels = [],
    messages,
    override = null,
    labelOverrides = [],
    subject,
    tab,
    unread = false,
    waiting,
  }: ThreadInput
): ThreadDetail => ({
  thread: {
    id,
    accountId: ACCOUNT_ID,
    subject,
    snippet: snippetOf(messages),
    from,
    fromEmail: emailOf(from),
    unread,
    lastMessageAt: messages.at(-1)?.sentAt ?? FIXTURE_NOW,
    messageCount: messages.length,
    tab,
    labels,
    ...(waiting ? { waiting } : {}),
    ...draftSummary(draft),
  },
  sender: { email: emailOf(from), override, labelOverrides },
  messages,
  draft,
});
