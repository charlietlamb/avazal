import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { DraftPanel } from "@/components/mail/drafts/draft-panel";
import { SkippedBar } from "@/components/mail/list/skipped-bar";
import { WaitingLine } from "@/components/mail/list/waiting-line";
import { firstName } from "@/mail/compose/recipients/addresses";
import { draftView } from "@/mail/drafts/draft-view";
import { counterpart, type Owner } from "@/mail/people";
import { readerFooter } from "@/mail/reader/reader-footer";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ThreadFooter({
  detail,
  now,
  owner,
}: {
  readonly detail: ThreadDetail;
  readonly now: Date;
  readonly owner: Owner;
}) {
  const { drafts } = useMailActions();
  const draft = draftView(detail, drafts.requests[detail.thread.id], now);
  if (draft.kind !== "none") {
    return <DraftPanel detail={detail} now={now} view={draft} />;
  }
  const footer = readerFooter(detail);
  switch (footer.kind) {
    case "skipped":
      return <SkippedBar detail={detail} />;
    case "waiting":
      return (
        <WaitingLine
          name={firstName(counterpart(detail.messages, owner)?.name ?? "them")}
          now={now}
          waiting={footer.waiting}
        />
      );
    default:
      return null;
  }
}
