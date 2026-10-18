import type { ThreadId } from "@avazal/schema/mail";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ReaderBar } from "@/components/mail/reader-bar";
import { ReaderHeader } from "@/components/mail/reader-header";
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
      </article>
    </>
  );
}
