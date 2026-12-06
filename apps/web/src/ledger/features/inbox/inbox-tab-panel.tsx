import { ChainLinkRow } from "@/ledger/features/chains/chain-link-row";
import { chainLinks } from "@/ledger/features/chains/chain-links";
import { InboxFiles } from "@/ledger/features/inbox/inbox-files";
import type { InboxTab } from "@/ledger/features/inbox/use-inbox-detail";
import { ThreadTimeline } from "@/ledger/features/timeline/thread-timeline";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxTabPanel({
  tab,
  view,
}: {
  readonly tab: InboxTab;
  readonly view: InboxDetailView;
}) {
  switch (tab) {
    case "files":
      return <InboxFiles files={view.files} />;
    case "linked":
      return (
        <div className="mt-7 flex flex-col px-2">
          {chainLinks(view.linked).map((link) => (
            <ChainLinkRow key={link.id} link={link} />
          ))}
        </div>
      );
    default:
      return (
        <ThreadTimeline
          askId={view.askId}
          checks={view.checks}
          events={tab === "thread" ? view.thread : view.events}
          key={tab}
        />
      );
  }
}
