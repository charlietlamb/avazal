import type { ComposeDraft, SmartLabel } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { FolderViewHeader } from "@/components/mail/folder-view-header";
import { InboxTabs } from "@/components/mail/inbox-tabs";
import { LabelViewHeader } from "@/components/mail/label-view-header";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadList } from "@/components/mail/thread-list";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import type { InboxState } from "@/mail/mail-state";
import {
  isLabelView,
  type MailView,
  matchView,
  viewEmpty,
} from "@/mail/mail-view";

export function ThreadListPane({
  composeDrafts,
  cursor,
  inbox,
  label,
  now,
  readerOpen,
  selectedId,
  view,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly cursor: string | null;
  readonly inbox: InboxState;
  readonly label: SmartLabel | null;
  readonly now: Date;
  readonly readerOpen: boolean;
  readonly selectedId: string | null;
  readonly view: MailView;
}) {
  return (
    <aside
      className={cn(
        "flex w-[320px] shrink-0 flex-col border-border border-r xl:w-[380px]",
        readerOpen && "max-lg:hidden"
      )}
    >
      <header className="flex h-12 shrink-0 items-center border-border border-b px-3">
        {matchView(view, {
          tab: (tab) => <InboxTabs tab={tab} />,
          label: () => <LabelViewHeader label={label} />,
          folder: (folder) => <FolderViewHeader folder={folder} />,
        })}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5">
        {inbox.status === "loading" ? <ThreadRowSkeletons /> : null}
        {inbox.status === "error" ? (
          <div className="px-3 py-2.5">
            <RetryMessage error={inbox.error} subject="your inbox" />
          </div>
        ) : null}
        {inbox.status === "ready" ? (
          <ThreadList
            composeDrafts={composeDrafts}
            cursor={cursor}
            empty={viewEmpty(view, label)}
            now={now}
            page={inbox.page}
            selectedId={selectedId}
            viewLabelId={isLabelView(view) ? view.label : null}
          />
        ) : null}
      </div>
    </aside>
  );
}
