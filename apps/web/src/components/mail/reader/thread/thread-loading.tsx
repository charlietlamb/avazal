import type { ThreadRow } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";
import { ReaderBar } from "@/components/mail/reader/reader-bar";
import { ThreadDoneButton } from "@/components/mail/reader/thread/thread-done-button";
import { ThreadMore } from "@/components/mail/reader/thread/thread-more";

const MESSAGES: readonly (readonly number[])[] = [
  [180, 620, 440],
  [140, 560],
];

function SkeletonMessage({ bars }: { readonly bars: readonly number[] }) {
  return (
    <div className={cn("flex gap-2", STREAM_INSET)} data-skeleton-message="">
      <div className="mt-px size-8 shrink-0 rounded-lg bg-alpha-4" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-1">
        {bars.map((width, index) => (
          <div
            className={cn(
              "h-2.5 max-w-full rounded-[5px]",
              index === 0 ? "bg-alpha-8" : "bg-alpha-4"
            )}
            key={width}
            style={{ width }}
          />
        ))}
      </div>
    </div>
  );
}

export function ThreadLoading({ row }: { readonly row: ThreadRow | null }) {
  return (
    <>
      <ReaderBar subject={row?.subject}>
        {row ? (
          <>
            <ThreadDoneButton />
            <ThreadMore account={null} thread={row} />
          </>
        ) : null}
      </ReaderBar>
      <div
        aria-busy
        className="h-65 shrink-0 pt-6 pb-7"
        data-design="thread-loading"
        data-skeleton=""
      >
        <div className="flex flex-col gap-5" data-messages="">
          {MESSAGES.map((bars) => (
            <SkeletonMessage bars={bars} key={bars.join()} />
          ))}
        </div>
      </div>
    </>
  );
}
