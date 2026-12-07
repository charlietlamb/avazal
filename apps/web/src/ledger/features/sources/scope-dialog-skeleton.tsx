import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import {
  SkeletonText,
  skeletonWidth,
} from "@avazal/ui/components/ui/skeleton-text";

const ROWS = [0, 1, 2, 3, 4] as const;

export function ScopeDialogSkeleton() {
  return (
    <SkeletonScope label="Loading">
      <div className="skeleton-fade flex h-93 shrink-0 flex-col gap-2">
        <span className="skeleton-block h-8 shrink-0 rounded-md" />
        {ROWS.map((index) => (
          <div className="flex h-9 shrink-0 items-center px-2" key={index}>
            <SkeletonText
              className="text-label/4.5"
              width={skeletonWidth(index, 96, 200)}
            />
          </div>
        ))}
      </div>
    </SkeletonScope>
  );
}
