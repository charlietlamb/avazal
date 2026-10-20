import type { ComposeDraft, SmartLabel } from "@avazal/schema/mail-ai";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { cn } from "@avazal/ui/lib/utils";
import { FolderViewHeader } from "@/components/mail/folder-view-header";
import { InboxListBody } from "@/components/mail/inbox-list-body";
import { InboxTabs } from "@/components/mail/inbox-tabs";
import { LabelViewHeader } from "@/components/mail/label-view-header";
import { ScheduledList } from "@/components/mail/scheduled-list";
import type { InboxState } from "@/mail/mail-state";
import {
  isLabelView,
  isScheduledView,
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
  inbox,
  label,
  now,
  readerOpen,
  scheduled,
  selectedId,
  view,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly inbox: InboxState;
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly readerOpen: boolean;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly selectedId: string | null;
  readonly view: MailView;
}) {
  const empty = viewEmpty(view, label);
  return (
    <aside
      className={cn(
        "flex w-[320px] shrink-0 flex-col border-border border-r max-md:w-full max-md:border-r-0 xl:w-[380px]",
        readerOpen && "max-lg:hidden"
      )}
    >
      <header className="flex h-12 shrink-0 items-center border-border border-b px-3">
        {matchView(view, {
          tab: (tab) => <InboxTabs tab={tab} />,
          label: () => <LabelViewHeader label={label} />,
          folder: () => <FolderViewHeader title={viewTitle(view, label)} />,
          scheduled: () => <FolderViewHeader title={viewTitle(view, label)} />,
        })}
      </header>
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5"
        key={viewKey(view)}
      >
        {isScheduledView(view) ? (
          <ScheduledList
            empty={empty}
            now={now}
            selectedId={selectedId}
            sends={scheduled}
          />
        ) : (
          <InboxListBody
            composeDrafts={composeDrafts}
            empty={empty}
            inbox={inbox}
            now={now}
            selectedId={selectedId}
            title={errorSubject(view, label)}
            viewKey={viewKey(view)}
            viewLabelId={isLabelView(view) ? view.label : null}
          />
        )}
      </div>
    </aside>
  );
}
