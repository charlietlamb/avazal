import type { ComposeDraft, SmartLabelId } from "@avazal/schema/mail-ai";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadList } from "@/components/mail/thread-list";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import type { InboxState } from "@/mail/mail-state";

export function InboxListBody({
  composeDrafts,
  cursor,
  empty,
  inbox,
  now,
  selectedId,
  viewLabelId,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly cursor: string | null;
  readonly empty: string;
  readonly inbox: InboxState;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly viewLabelId: SmartLabelId | null;
}) {
  switch (inbox.status) {
    case "loading":
      return <ThreadRowSkeletons />;
    case "error":
      return (
        <div className="px-3 py-2.5">
          <RetryMessage error={inbox.error} subject="your inbox" />
        </div>
      );
    default:
      return (
        <ThreadList
          composeDrafts={composeDrafts}
          cursor={cursor}
          empty={empty}
          now={now}
          page={inbox.page}
          selectedId={selectedId}
          viewLabelId={viewLabelId}
        />
      );
  }
}
