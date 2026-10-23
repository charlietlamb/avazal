import type { InboxPage } from "@avazal/schema/mail";
import type { ComposeDraft, SmartLabel } from "@avazal/schema/mail-ai";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { FilterPills } from "@/components/mail/filter-pills";
import { InboxListBody } from "@/components/mail/inbox-list-body";
import { ScheduledList } from "@/components/mail/scheduled-list";
import type { InboxState } from "@/mail/mail-state";
import {
  isLabelView,
  isScheduledView,
  isTabView,
  type MailView,
  matchView,
  viewEmpty,
  viewKey,
  viewTitle,
} from "@/mail/mail-view";

const errorSubject = (view: MailView, label: SmartLabel | null) =>
  matchView(view, {
    tab: () => "your inbox",
    label: () => viewTitle(view, label),
    folder: () => viewTitle(view, label).toLowerCase(),
    scheduled: () => "scheduled sends",
  });

export function ThreadListPane({
  composeDrafts,
  countsPage,
  inbox,
  label,
  now,
  scheduled,
  selectedId,
  view,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly countsPage: InboxPage | null;
  readonly inbox: InboxState;
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly selectedId: string | null;
  readonly view: MailView;
}) {
  const empty = viewEmpty(view, label);
  const page = inbox.status === "ready" ? inbox.page : countsPage;
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {(isTabView(view) || isLabelView(view)) &&
      page?.mailboxes.length !== 0 ? (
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
            selectedId={selectedId}
            sends={scheduled}
            view={view}
          />
        ) : (
          <InboxListBody
            composeDrafts={composeDrafts}
            empty={empty}
            inbox={inbox}
            now={now}
            selectedId={selectedId}
            title={errorSubject(view, label)}
            view={view}
            viewKey={viewKey(view)}
          />
        )}
      </div>
    </section>
  );
}
