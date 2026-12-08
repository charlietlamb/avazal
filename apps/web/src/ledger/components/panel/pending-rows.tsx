import {
  SkeletonText,
  skeletonWidth,
} from "@avazal/ui/components/ui/skeleton-text";

const ROWS = Array.from({ length: 16 }, (_, index) => index);

export function PendingRows() {
  return (
    <div className="skeleton-fade flex min-h-0 grow basis-0 flex-col overflow-hidden px-(--panel-inset) pt-1">
      <div className="flex h-9 shrink-0 items-center px-3">
        <SkeletonText className="text-xs/4" width={56} />
      </div>
      {ROWS.map((index) => (
        <div
          className="flex h-10 shrink-0 items-center gap-2.5 px-2"
          key={index}
        >
          <span className="skeleton-block size-5 shrink-0 rounded-sm" />
          <SkeletonText
            className="text-label/4.5"
            width={skeletonWidth(index, 72, 176)}
          />
          <SkeletonText
            className="ml-auto text-xs/4"
            width={skeletonWidth(index + 5, 28, 44)}
          />
        </div>
      ))}
    </div>
  );
}
