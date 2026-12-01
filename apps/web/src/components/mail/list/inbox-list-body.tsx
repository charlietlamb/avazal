import type { ComposeDraft } from "@avazal/schema/mail/ai";
import { InboxEmpty } from "@/components/mail/list/inbox-empty";
import { ListError } from "@/components/mail/list/list-error";
import { ImportingRows } from "@/components/mail/list/rows/importing-rows";
import { ThreadRowSkeletons } from "@/components/mail/list/rows/thread-row-skeletons";
import { ThreadList } from "@/components/mail/list/thread-list";
import { ConnectPrompt } from "@/components/mail/sidebar/connect-prompt";
import { firstSync } from "@/mail/data/mailbox-status";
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
      return <ThreadRowSkeletons />;
    case "error":
      return <ListError error={inbox.error} subject={title} />;
    default: {
      const { mailboxes, threads } = inbox.page;
      if (mailboxes.length === 0) {
        return <ConnectPrompt />;
      }
      const importing = isTabView(view) && firstSync(mailboxes) !== null;
      const listed = threads.length > 0 || composeDrafts.length > 0;
      if (isTabView(view) && !listed && !importing) {
        return <InboxEmpty page={inbox.page} tab={view.tab} />;
      }
      return (
        <>
          {importing && !listed ? null : (
            <ThreadList
              empty={empty}
              loaded={threads.length}
              now={now}
              pending={inbox.pending}
              rows={orderedRows(threads, composeDrafts, [])}
              view={view}
              viewKey={viewKey}
            />
          )}
          {importing ? <ImportingRows /> : null}
        </>
      );
    }
  }
}
