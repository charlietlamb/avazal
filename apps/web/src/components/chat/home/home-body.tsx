import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LoadFailure } from "@/chat/data/chat-data";
import { InlineError } from "@/components/errors/inline-error";

export function HomeBody({
  children,
  className,
  empty,
  footer,
  failure,
  isEmpty = false,
  loading = false,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly empty?: ReactNode;
  readonly footer?: ReactNode;
  readonly failure?: LoadFailure | null;
  readonly isEmpty?: boolean;
  readonly loading?: boolean;
}) {
  let body: ReactNode = (
    <SkeletonScope loading={loading}>{children}</SkeletonScope>
  );
  if (isEmpty && !loading) {
    body = empty;
  }
  if (failure) {
    body = (
      <InlineError
        className="m-4"
        error={failure.error}
        onRetry={failure.retry}
        subject="this view"
      />
    );
  }
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pt-2 pb-4 [scrollbar-gutter:stable]",
        className
      )}
    >
      <div className="flex grow flex-col">{body}</div>
      {footer}
    </div>
  );
}
