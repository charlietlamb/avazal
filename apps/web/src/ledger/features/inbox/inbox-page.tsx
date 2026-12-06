import { Suspense } from "react";
import { Panel } from "@/ledger/components/panel/panel";
import { InboxDetail } from "@/ledger/features/inbox/inbox-detail";
import { InboxList } from "@/ledger/features/inbox/inbox-list";
import { InboxListSkeleton } from "@/ledger/features/inbox/inbox-list-skeleton";
import { useInboxSearch } from "@/ledger/features/inbox/use-inbox-search";

export function InboxPage() {
  const { open } = useInboxSearch();
  return (
    <Panel>
      <Panel.Split>
        <section className="flex w-85 shrink-0 flex-col shadow-[inset_-0.5px_0_0_var(--color-border-subtle)] max-md:w-full">
          <Panel.Header className="shadow-none">
            <Panel.Title>Inbox</Panel.Title>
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
