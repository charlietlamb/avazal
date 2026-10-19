import { cn } from "@avazal/ui/lib/utils";
import { ReaderHeader } from "@/components/mail/reader-header";

const COLLAPSED_ROWS = [
  { key: "first", snippet: "w-2/3" },
  { key: "second", snippet: "w-1/2" },
];

export function ReaderSkeleton() {
  return (
    <>
      <ReaderHeader />
      <div
        aria-busy="true"
        aria-label="Loading thread"
        className="flex flex-col gap-5 px-8 pt-8 xl:pr-[120px] xl:pl-10"
        data-skeleton
        role="status"
      >
        <span className="skeleton-text w-80 max-w-full text-[24px] leading-[30px]">
          Subject
        </span>
        <span className="-mt-2.5 flex items-center gap-2.5">
          <span className="skeleton-block size-5 shrink-0 rounded-full" />
          <span className="skeleton-text w-56 max-w-full text-[13px] leading-4">
            Participants
          </span>
        </span>
        <div className="flex flex-col border-border border-t">
          {COLLAPSED_ROWS.map((row) => (
            <span
              className="flex h-10 items-center gap-2.5 border-border border-b"
              key={row.key}
            >
              <span className="skeleton-block size-5 shrink-0 rounded-full" />
              <span className="skeleton-text w-24 shrink-0 text-[13px] leading-4">
                Sender
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "skeleton-text block text-[13px] leading-4",
                    row.snippet
                  )}
                >
                  Snippet
                </span>
              </span>
              <span className="skeleton-text w-10 shrink-0 text-xs leading-4">
                Oct 1
              </span>
            </span>
          ))}
          <span className="flex flex-col gap-3 pt-[14px] pb-[18px]">
            <span className="flex items-center gap-2.5">
              <span className="skeleton-block size-5 shrink-0 rounded-full" />
              <span className="skeleton-text w-32 text-[13px] leading-4">
                Sender
              </span>
            </span>
            <span className="flex flex-col gap-1 pl-[30px]">
              <span className="skeleton-text w-full text-[14px] leading-[22px]">
                Body
              </span>
              <span className="skeleton-text w-2/3 text-[14px] leading-[22px]">
                Body
              </span>
            </span>
          </span>
        </div>
      </div>
    </>
  );
}
