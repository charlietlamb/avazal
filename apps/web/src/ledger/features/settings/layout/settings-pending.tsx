import {
  SkeletonText,
  skeletonWidth,
} from "@avazal/ui/components/ui/skeleton-text";
import { Settings } from "@/ledger/features/settings/layout/settings";

const ROWS = [0, 1, 2] as const;

export function SettingsPending() {
  return (
    <Settings>
      <section className="flex flex-col">
        <div className="flex h-8 items-center">
          <SkeletonText className="text-xs/4" width={64} />
        </div>
        {ROWS.map((index) => (
          <div className="flex h-12 items-center justify-between" key={index}>
            <SkeletonText
              className="text-label/4.5"
              width={skeletonWidth(index, 64, 140)}
            />
            <SkeletonText
              className="text-label/4.5"
              width={skeletonWidth(index + 3, 48, 96)}
            />
          </div>
        ))}
      </section>
    </Settings>
  );
}
