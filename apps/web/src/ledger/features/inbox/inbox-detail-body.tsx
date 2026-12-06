import { InboxDetailHeader } from "@/ledger/features/inbox/inbox-detail-header";
import { InboxFooter } from "@/ledger/features/inbox/inbox-footer";
import { InboxHeading } from "@/ledger/features/inbox/inbox-heading";
import { InboxTabPanel } from "@/ledger/features/inbox/inbox-tab-panel";
import { InboxTabs } from "@/ledger/features/inbox/inbox-tabs";
import { useInboxDetail } from "@/ledger/features/inbox/use-inbox-detail";

export function InboxDetailBody({ ask }: { readonly ask: string }) {
  const { view, tab, setTab, counts, mark, done } = useInboxDetail(ask);
  return (
    <>
      <InboxDetailHeader done={done} mark={mark} view={view} />
      <InboxTabs counts={counts} onTab={setTab} tab={tab} view={view} />
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto overscroll-y-contain px-5 pt-7 pb-9">
        <div className="flex w-full max-w-190 flex-col">
          <InboxHeading view={view} />
          <InboxTabPanel tab={tab} view={view} />
        </div>
      </div>
      <InboxFooter view={view} />
    </>
  );
}
