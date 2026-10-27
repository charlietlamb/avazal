import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function HomeBody({
  children,
  className,
  empty,
  footer,
  isEmpty = false,
  loading = false,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly empty?: ReactNode;
  readonly footer?: ReactNode;
  readonly isEmpty?: boolean;
  readonly loading?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pt-2 pb-4 [scrollbar-gutter:stable]",
        className
      )}
    >
      {isEmpty && !loading ? (
        empty
      ) : (
        <SkeletonScope loading={loading}>{children}</SkeletonScope>
      )}
      {footer}
    </div>
  );
}
