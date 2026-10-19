import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { ReaderBar } from "@/components/mail/reader-bar";
import { ThreadFooter } from "@/components/mail/thread-footer";
import { ThreadMessages } from "@/components/mail/thread-messages";

export function ThreadReader({
  detail,
  labels,
  now,
  ownerEmail,
  threads,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
  readonly now: Date;
  readonly ownerEmail: string | null;
  readonly threads: readonly ThreadRow[];
}) {
  const owner = { email: ownerEmail };
  return (
    <>
      <ReaderBar detail={detail} labels={labels} threads={threads} />
      <article className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-8 pt-8 pb-10 xl:pr-[120px] xl:pl-10">
        <div className="flex max-w-[660px] flex-col gap-5">
          <h1 className="text-balance font-semibold text-[24px] text-ink leading-[30px] tracking-[-0.02em]">
            {detail.thread.subject || "(no subject)"}
          </h1>
          <ThreadMessages
            key={detail.thread.id}
            messages={detail.messages}
            now={now}
            owner={owner}
          />
          <ThreadFooter detail={detail} now={now} owner={owner} />
        </div>
      </article>
    </>
  );
}
