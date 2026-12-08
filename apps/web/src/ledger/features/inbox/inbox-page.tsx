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
        <section className="flex w-85 shrink-0 flex-col shadow-[inset_-0.5px_0_0_var(--color-border-subtle)] max-md:w-full md:[--panel-inset:--spacing(5)]">
          <Panel.Header className="pl-[calc(var(--panel-inset)+--spacing(3))]">
            <Panel.Actions>
              <InboxTune />
            </Panel.Actions>
          </Panel.Header>
          <Suspense fallback={<InboxListSkeleton />}>
            <InboxList />
          </Suspense>
        </section>
        <InboxDetail ask={open} />
      </Panel.Split>
    </Panel>
  );
}
