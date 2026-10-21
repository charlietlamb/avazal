import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { ConnectPrompt } from "@/components/mail/connect-prompt";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadList } from "@/components/mail/thread-list";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import { orderedRows } from "@/mail/list-items";
import type { InboxState } from "@/mail/mail-state";
import type { MailView } from "@/mail/mail-view";

export function InboxListBody({
  composeDrafts,
  empty,
  inbox,
  now,
  selectedId,
  title,
  view,
  viewKey,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly empty: string;
  readonly inbox: InboxState;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly title: string;
  readonly view: MailView;
  readonly viewKey: string;
}) {
  switch (inbox.status) {
    case "loading":
      return <ThreadRowSkeletons view={view} />;
    case "error":
      return (
        <div className="px-3 py-2.5">
          <RetryMessage error={inbox.error} subject={title} />
        </div>
      );
    default:
      return inbox.page.mailboxes.length === 0 ? (
        <ConnectPrompt />
      ) : (
        <ThreadList
          empty={empty}
          labels={inbox.page.labels}
          loaded={inbox.page.threads.length}
          now={now}
          pending={inbox.pending}
          rows={orderedRows(view, inbox.page.threads, composeDrafts, [])}
          selectedId={selectedId}
          view={view}
          viewKey={viewKey}
        />
      );
  }
}
