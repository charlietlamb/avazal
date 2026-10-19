import type { Tab } from "@avazal/schema/mail-ai";
import { InboxTabs } from "@/components/mail/inbox-tabs";
import { RetryMessage } from "@/components/mail/retry-message";
import { ThreadList } from "@/components/mail/thread-list";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import type { InboxState } from "@/mail/mail-state";

export function ThreadListPane({
  inbox,
  now,
  selectedId,
  tab,
}: {
  readonly inbox: InboxState;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly tab: Tab;
}) {
  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-border border-r">
      <header className="flex h-12 shrink-0 items-center border-border border-b px-3">
        <InboxTabs tab={tab} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5">
        {inbox.status === "loading" ? <ThreadRowSkeletons /> : null}
        {inbox.status === "error" ? (
          <div className="px-3 py-2.5">
            <RetryMessage message="Couldn't load your inbox." />
          </div>
        ) : null}
        {inbox.status === "ready" ? (
          <ThreadList
            now={now}
            page={inbox.page}
            selectedId={selectedId}
            tab={tab}
          />
        ) : null}
      </div>
    </aside>
  );
}
