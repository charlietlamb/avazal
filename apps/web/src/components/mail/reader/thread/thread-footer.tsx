import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { DraftPanel } from "@/components/mail/drafts/draft-panel";
import { draftView } from "@/mail/drafts/draft-view";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ThreadFooter({
  detail,
  now,
}: {
  readonly detail: ThreadDetail;
  readonly now: Date;
}) {
  const { drafts } = useMailActions();
  const draft = draftView(detail, drafts.requests[detail.thread.id], now);
  return draft.kind === "none" ? null : (
    <DraftPanel detail={detail} now={now} view={draft} />
  );
}
