import type { InboxPage } from "@avazal/schema/mail";
import type { ComposeDraft, SmartLabelId } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { useEffect, useEffectEvent } from "react";
import { ComposeDraftRow } from "@/components/mail/compose-draft-row";
import { ConnectPrompt } from "@/components/mail/connect-prompt";
import { ThreadRow } from "@/components/mail/thread-row";
import { ThreadRowSkeletons } from "@/components/mail/thread-row-skeletons";
import { useMoreThreads } from "@/mail/use-more-threads";
import { useVirtualRows } from "@/mail/use-virtual-rows";

export function ThreadList({
  composeDrafts,
  empty,
  page,
  pending,
  now,
  selectedId,
  viewKey,
  viewLabelId,
}: {
  readonly composeDrafts: readonly ComposeDraft[];
  readonly empty: string;
  readonly page: InboxPage;
  readonly pending: boolean;
  readonly now: Date;
  readonly selectedId: string | null;
  readonly viewKey: string;
  readonly viewLabelId: SmartLabelId | null;
}) {
  const ids = [
    ...composeDrafts.map((draft) => draft.id),
    ...page.threads.map((thread) => thread.id),
  ];
  const { list, start, end, padding } = useVirtualRows(ids);
  const more = useMoreThreads(page.threads.length);
  const reachedEnd = !pending && ids.length > 0 && end >= ids.length;
  const loadMore = useEffectEvent(more.load);
  useEffect(() => {
    if (reachedEnd && !more.loading) {
      loadMore();
    }
  }, [reachedEnd, more.loading]);
  if (page.mailboxes.length === 0) {
    return <ConnectPrompt />;
  }
  const cursorShown = selectedId === null;
  const drafts = composeDrafts.slice(start, end);
  const threads = page.threads.slice(
    Math.max(start - composeDrafts.length, 0),
    Math.max(end - composeDrafts.length, 0)
  );
  return (
    <>
      {ids.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-ink-faint leading-[18px]">
          {empty}
        </p>
      ) : null}
      <ul
        aria-label="Threads"
        className={cn(
          "flex flex-col transition-opacity",
          pending && "opacity-60"
        )}
        data-pending={pending || undefined}
        data-view={pending ? undefined : viewKey}
        ref={list}
        style={padding}
      >
        {drafts.map((draft) => (
          <ComposeDraftRow
            cursorShown={cursorShown}
            draft={draft}
            key={draft.id}
            now={now}
            selected={draft.id === selectedId}
          />
        ))}
        {threads.map((thread) => (
          <ThreadRow
            cursorShown={cursorShown}
            hiddenLabel={viewLabelId}
            key={thread.id}
            labels={page.labels}
            now={now}
            selected={thread.id === selectedId}
            thread={thread}
          />
        ))}
      </ul>
      {more.loading && !pending ? <ThreadRowSkeletons /> : null}
    </>
  );
}
