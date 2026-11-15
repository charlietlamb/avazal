import type { ComposeDraft } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { InboxListBody } from "@/components/mail/list/inbox-list-body";
import { ScheduledList } from "@/components/mail/sending/scheduled/scheduled-list";
import { FilterPills } from "@/components/mail/tabs/filter-pills";
import type { InboxState } from "@/mail/state/mail-state";
import {
  isScheduledView,
  isTabView,
  type MailView,
  matchView,
  viewEmpty,
  viewKey,
  viewTitle,
} from "@/mail/state/mail-view";

const errorSubject = (view: MailView) =>
  matchView(view, {
    tab: () => "your inbox",
    folder: () => viewTitle(view).toLowerCase(),
    scheduled: () => "scheduled sends",
  });

export function ThreadListPane({
  composeDrafts,
  countsPage,
  inbox,
  now,
  scheduled,
  view,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly countsPage: InboxPage | null;
  readonly inbox: InboxState;
  readonly now: Date;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly view: MailView;
}) {
  const empty = viewEmpty(view);
  const page = inbox.status === "ready" ? inbox.page : countsPage;
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {isTabView(view) && page?.mailboxes.length !== 0 ? (
        <FilterPills page={page} view={view} />
      ) : null}
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto"
        key={viewKey(view)}
      >
        {isScheduledView(view) ? (
          <ScheduledList
            empty={empty}
            now={now}
            sends={scheduled}
            view={view}
          />
        ) : (
          <InboxListBody
            composeDrafts={composeDrafts}
            empty={empty}
            inbox={inbox}
            now={now}
            title={errorSubject(view)}
            view={view}
            viewKey={viewKey(view)}
          />
        )}
      </div>
    </section>
  );
}
