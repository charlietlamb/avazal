import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import {
  SkeletonText,
  skeletonWidth,
} from "@avazal/ui/components/ui/skeleton-text";

const FIELDS = [0, 1, 2, 3] as const;

export function EventPaneSkeleton() {
  return (
    <SkeletonScope label="Loading event">
      <aside className="flex h-full w-full flex-col bg-panel">
        <header className="flex h-13 shrink-0 items-center pr-3 pl-5 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]">
          <SkeletonText className="text-label/4.5" width={112} />
        </header>
        <div className="flex flex-col gap-6 px-6 pt-6">
          <SkeletonText className="text-page/6.5" width="62%" />
          <div className="flex flex-col">
            {FIELDS.map((index) => (
              <div className="flex h-8 items-center gap-4" key={index}>
                <SkeletonText
                  className="w-24 text-label/4.5"
                  width={skeletonWidth(index, 48, 80)}
                />
                <SkeletonText
                  className="text-label/4.5"
                  width={skeletonWidth(index + 2, 96, 200)}
                />
              </div>
            ))}
          </div>
        </div>
      </aside>
    </SkeletonScope>
  );
}
