import type {
  ThreadDetail,
  ThreadDraft,
  ThreadMessage,
} from "@avazal/schema/mail/ai";
import { draftSummaryField } from "@/components/dev/mail/fixtures/mail-fixture-builders";

export interface DraftEdits {
  readonly drafts: Readonly<Record<string, ThreadDraft | null>>;
  readonly replies: Readonly<Record<string, ThreadMessage>>;
}

export const NO_DRAFT_EDITS: DraftEdits = { drafts: {}, replies: {} };

const withDraft = (detail: ThreadDetail, draft: ThreadDraft | null) => {
  const { draft: _previous, ...thread } = detail.thread;
  return {
    ...detail,
    thread: { ...thread, ...draftSummaryField(draft) },
    draft,
  };
};

const withReply = (detail: ThreadDetail, reply: ThreadMessage) => ({
  ...detail,
  thread: {
    ...detail.thread,
    snippet: reply.text.split("\n")[0] ?? "",
    lastMessageAt: reply.sentAt,
    messageCount: detail.messages.length + 1,
  },
  messages: [...detail.messages, reply],
});

export const withDraftEdits = (
  detail: ThreadDetail,
  edits: DraftEdits
): ThreadDetail => {
  const threadId = detail.thread.id;
  const draft = edits.drafts[threadId];
  const reply = edits.replies[threadId];
  const drafted = draft === undefined ? detail : withDraft(detail, draft);
  return reply ? withReply(drafted, reply) : drafted;
};

export const editDraft = <Edits extends DraftEdits>(
  edits: Edits,
  threadId: string,
  draft: ThreadDraft | null
): Edits => ({ ...edits, drafts: { ...edits.drafts, [threadId]: draft } });

export const editReply = <Edits extends DraftEdits>(
  edits: Edits,
  threadId: string,
  reply: ThreadMessage
): Edits => ({ ...edits, replies: { ...edits.replies, [threadId]: reply } });
