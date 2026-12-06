import { InboxDetailHeader } from "@/ledger/features/inbox/inbox-detail-header";
import { InboxFiles } from "@/ledger/features/inbox/inbox-files";
import { InboxFooter } from "@/ledger/features/inbox/inbox-footer";
import { InboxHeading } from "@/ledger/features/inbox/inbox-heading";
import { InboxTabs } from "@/ledger/features/inbox/inbox-tabs";
import { useInboxDetail } from "@/ledger/features/inbox/use-inbox-detail";
import { ThreadTimeline } from "@/ledger/features/timeline/thread-timeline";

export function InboxDetailBody({ ask }: { readonly ask: string }) {
  const { view, tab, setTab, mark, done, openSource } = useInboxDetail(ask);
  return (
    <>
      <InboxDetailHeader done={done} mark={mark} view={view} />
      <InboxTabs onTab={setTab} tab={tab} view={view} />
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto overscroll-y-contain px-5 pt-7 pb-9">
        <div className="flex w-full max-w-190 flex-col">
          <InboxHeading view={view} />
          {tab === "files" ? (
            <InboxFiles files={view.files} />
          ) : (
            <ThreadTimeline
              askId={view.askId}
              checks={view.checks}
              events={view[tab === "activity" ? "events" : tab]}
              key={tab}
            />
          )}
        </div>
      </div>
      <InboxFooter openSource={openSource} view={view} />
    </>
  );
}
