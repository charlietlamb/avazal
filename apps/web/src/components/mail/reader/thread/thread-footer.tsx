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
  const view = draftView(detail, drafts.requests[detail.thread.id], now);
  if (view.kind !== "none") {
    return <DraftPanel detail={detail} view={view} />;
  }
  return detail.draft?.sending === undefined ? null : (
    <DraftPanel detail={detail} view={{ kind: "write", followUp: false }} />
  );
}
