import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { DraftComposer } from "@/components/mail/drafts/draft-composer";
import { DraftNotice } from "@/components/mail/drafts/draft-notice";
import { type DraftView, draftEditorKey } from "@/mail/drafts/draft-view";
import { useMailActions } from "@/mail/threads/mail-actions";

export function DraftPanel({
  detail,
  now,
  view,
}: {
  readonly detail: ThreadDetail;
  readonly now: Date;
  readonly view: Exclude<DraftView, { kind: "none" }>;
}) {
  const { drafts } = useMailActions();
  const request = () => drafts.request(detail);
  switch (view.kind) {
    case "write":
      return view.followUp ? (
        <DraftNotice action="Write a follow-up" onAction={request}>
          Waiting on a reply
        </DraftNotice>
      ) : (
        <DraftNotice action="Write a draft" onAction={request}>
          No draft yet
        </DraftNotice>
      );
    case "writing":
      return <DraftNotice>Writing a draft…</DraftNotice>;
    case "slow":
      return (
        <DraftNotice action="Try again" onAction={request}>
          This draft is taking longer than usual.
        </DraftNotice>
      );
    case "failed":
      return (
        <DraftNotice action="Try again" onAction={request}>
          Couldn't write a draft
        </DraftNotice>
      );
    default:
      return (
        <DraftComposer
          before={view.before}
          content={view.content}
          detail={detail}
          draft={view.draft}
          key={draftEditorKey(view.draft, view.content)}
          now={now}
        />
      );
  }
}
