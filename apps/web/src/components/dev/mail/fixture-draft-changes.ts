import type {
  ReplyRequest,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import { Schema } from "effect";
import {
  FIXTURE_NOW,
  message,
  OWNER,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { readyDraft } from "@/components/dev/mail/fixtures/mail-fixture-drafts";
import { firstName, senderName } from "@/mail/compose/recipients/addresses";
import type { DraftEdit } from "@/mail/state/mail-state";

export const keptDraft = (draft: ThreadDraft): ThreadDraft =>
  draft.status._tag === "Stale"
    ? { ...draft, status: { _tag: "Ready", draft: draft.status.draft } }
    : draft;

export const discardedDraft = (draft: ThreadDraft): ThreadDraft => ({
  ...draft,
  status: { _tag: "Discarded" },
});

export const sentDraft = (draft: ThreadDraft): ThreadDraft => ({
  ...draft,
  status: { _tag: "Sent", edited: true },
});

const decodeAttachments = Schema.decodeSync(Schema.Array(Attachment));

export const editedDraft = (
  draft: ThreadDraft,
  edit: DraftEdit
): ThreadDraft => ({
  ...draft,
  editedBody: edit.body,
  attachments: decodeAttachments(edit.attachments),
  recipients: edit.recipients,
});

export const generatedDraft = (detail: ThreadDetail): ThreadDraft => {
  const status = detail.draft?.status;
  if (detail.draft && (status?._tag === "Ready" || status?._tag === "Stale")) {
    return {
      ...detail.draft,
      status: { _tag: "Ready", draft: status.draft },
      editedBody: null,
      regenerationFailedAt: null,
    };
  }
  const name = firstName(
    senderName(detail.thread.from, detail.thread.fromEmail)
  );
  return readyDraft(detail.thread.id.replace("mthr_", ""), {
    body: `Hi ${name}, no problem at all. {{gap:1}} works for us, and I'll move the kickoff invite.`,
    gaps: [
      {
        id: 1,
        label: "new date",
        question: "Which week should onboarding move to?",
      },
    ],
    to: [detail.thread.from],
  });
};

export const sentReply = (
  detail: ThreadDetail,
  reply: ReplyRequest,
  signature: string | null
) =>
  message(`mmsg_reply_${detail.thread.id}`, {
    from: OWNER,
    to: reply.recipients.to.join(", "),
    cc: reply.recipients.cc.join(", "),
    sentAt: FIXTURE_NOW,
    text: signature ? `${reply.body}\n\n${signature}` : reply.body,
  });
