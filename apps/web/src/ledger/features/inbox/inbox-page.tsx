import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { InboxDetail } from "@/ledger/features/inbox/inbox-detail";
import { InboxList } from "@/ledger/features/inbox/inbox-list";
import { InboxListSkeleton } from "@/ledger/features/inbox/inbox-list-skeleton";
import { InboxTune } from "@/ledger/features/inbox/inbox-tune";
import { useInboxSearch } from "@/ledger/features/inbox/use-inbox-search";

export function InboxPage() {
  const { open } = useInboxSearch();
  return (
    <Panel>
      <Panel.Split>
        <section className="flex w-100 shrink-0 flex-col bg-panel shadow-[inset_-0.5px_0_0_var(--color-border-subtle)] [--panel-inset:--spacing(5)] max-md:w-full">
          <Panel.Header className="h-13.5 pt-5 pr-3.25 pb-3.5 shadow-none md:[&>button]:-ml-3 [&_[data-layout-rider]>svg]:hidden [&_h1]:font-semibold [&_h1]:text-title/5">
            <Panel.Actions>
              <InboxTune />
            </Panel.Actions>
          </Panel.Header>
          <div className="flex grow basis-0 flex-col overflow-y-auto overscroll-y-contain [scrollbar-width:none]">
            <Suspense fallback={<InboxListSkeleton />}>
              <InboxList />
            </Suspense>
          </div>
        </section>
        <InboxDetail ask={open} />
      </Panel.Split>
    </Panel>
  );
}
