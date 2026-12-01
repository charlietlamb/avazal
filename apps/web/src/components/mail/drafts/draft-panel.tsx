import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { DraftCollapsed } from "@/components/mail/drafts/draft-collapsed";
import { DraftComposer } from "@/components/mail/drafts/draft-composer";
import { DraftFailed } from "@/components/mail/drafts/draft-failed";
import { DraftWriting } from "@/components/mail/drafts/draft-writing";
import {
  type DraftView,
  draftEditorKey,
  replyName,
} from "@/mail/drafts/draft-view";
import { useMailActions } from "@/mail/threads/mail-actions";

export function DraftPanel({
  detail,
  view,
}: {
  readonly detail: ThreadDetail;
  readonly view: Exclude<DraftView, { kind: "none" }>;
}) {
  const { drafts } = useMailActions();
  const request = () => drafts.request(detail);
  switch (view.kind) {
    case "write":
      return (
        <DraftCollapsed
          action={view.followUp ? "Draft follow-up" : "Draft reply"}
          name={replyName(detail)}
          onDraft={request}
        />
      );
    case "writing":
    case "slow":
      return (
        <DraftWriting
          detail={detail}
          onRetry={request}
          slow={view.kind === "slow"}
        />
      );
    case "failed":
      return <DraftFailed detail={detail} onRetry={request} />;
    default:
      return (
        <DraftComposer
          before={view.before}
          content={view.content}
          detail={detail}
          draft={view.draft}
          key={draftEditorKey(view.draft, view.content)}
        />
      );
  }
}
