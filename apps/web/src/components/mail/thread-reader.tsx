import type { ThreadId } from "@avazal/schema/mail";
import { useSuspenseQuery } from "@tanstack/react-query";
import { DraftCard } from "@/components/mail/draft-card";
import { ReaderBar } from "@/components/mail/reader-bar";
import { ReaderHeader } from "@/components/mail/reader-header";
import { ThreadMessages } from "@/components/mail/thread-messages";
import { UpdateSummary } from "@/components/mail/update-summary";
import { WaitingPanel } from "@/components/mail/waiting-panel";
import { threadQuery, viewThreadsQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/use-mail-route";

export function ThreadReader({ threadId }: { readonly threadId: ThreadId }) {
  const { view } = useMailRoute();
  const { data: thread } = useSuspenseQuery(threadQuery(threadId));
  const { data: threads } = useSuspenseQuery(viewThreadsQuery(view));
  if (!thread) {
    return (
      <>
        <ReaderHeader />
        <p className="flex flex-1 items-center justify-center text-[13px] text-ink-faint">
          This thread is no longer here.
        </p>
      </>
    );
  }
  return (
    <>
      <ReaderBar thread={thread} threads={threads} />
      <article className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pt-8 pr-[120px] pb-10 pl-10">
        <h1 className="font-semibold text-[24px] text-ink leading-[30px] tracking-[-0.02em]">
          {thread.subject}
        </h1>
        {thread.keyFacts ? (
          <UpdateSummary thread={thread} />
        ) : (
          <ThreadMessages thread={thread} />
        )}
        {thread.draft ? (
          <DraftCard
            draft={thread.draft}
            key={`${thread.draft.id}:${thread.draft.basedOn}`}
            thread={thread}
          />
        ) : null}
        {thread.triage === "waiting" && thread.waiting ? (
          <WaitingPanel thread={thread} />
        ) : null}
      </article>
    </>
  );
}
