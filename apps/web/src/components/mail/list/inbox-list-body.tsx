import type { ComposeDraft } from "@avazal/schema/mail/ai";
import { InboxEmpty } from "@/components/mail/list/inbox-empty";
import { ThreadRowSkeletons } from "@/components/mail/list/rows/thread-row-skeletons";
import { ThreadList } from "@/components/mail/list/thread-list";
import { RetryMessage } from "@/components/mail/sending/retry-message";
import { ConnectPrompt } from "@/components/mail/sidebar/connect-prompt";
import { orderedRows } from "@/mail/list/list-items";
import type { InboxState } from "@/mail/state/mail-state";
import { isTabView, type MailView } from "@/mail/state/mail-view";

export function InboxListBody({
  composeDrafts,
  empty,
  inbox,
  now,
  title,
  view,
  viewKey,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly empty: string;
  readonly inbox: InboxState;
  readonly now: Date;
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
      if (inbox.page.mailboxes.length === 0) {
        return <ConnectPrompt />;
      }
      if (
        isTabView(view) &&
        inbox.page.threads.length === 0 &&
        composeDrafts.length === 0
      ) {
        return <InboxEmpty page={inbox.page} tab={view.tab} />;
      }
      return (
        <ThreadList
          empty={empty}
          labels={inbox.page.labels}
          loaded={inbox.page.threads.length}
          now={now}
          pending={inbox.pending}
          rows={orderedRows(view, inbox.page.threads, composeDrafts, [])}
          view={view}
          viewKey={viewKey}
        />
      );
  }
}
