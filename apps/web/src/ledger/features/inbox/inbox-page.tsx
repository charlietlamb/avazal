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
        <section className="flex w-85 shrink-0 flex-col shadow-[inset_-0.5px_0_0_var(--color-border-subtle)] [--panel-inset:--spacing(5)] max-md:w-full">
          <Panel.Header className="pr-[calc(var(--panel-inset)_-_--spacing(1.5))] md:[&>button]:-ml-3">
            <Panel.Actions>
              <InboxTune />
            </Panel.Actions>
          </Panel.Header>
          <div className="flex grow basis-0 flex-col gap-2 overflow-y-auto overscroll-y-contain [scrollbar-width:none]">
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
