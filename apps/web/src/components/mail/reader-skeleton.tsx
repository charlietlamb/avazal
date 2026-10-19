import { ReaderHeader } from "@/components/mail/reader-header";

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
        <span className="skeleton-text w-56 text-[13px] leading-4">
          Participants
        </span>
        <span className="skeleton-text w-full max-w-[660px] text-[14px] leading-[22px]">
          Body
        </span>
        <span className="skeleton-text w-2/3 max-w-[440px] text-[14px] leading-[22px]">
          Body
        </span>
      </div>
    </>
  );
}
