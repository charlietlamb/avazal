import { Badge } from "@avazal/ui/components/badge/badge";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function StatusLabel({
  children,
  className,
  tone,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly tone: StatusTone | null;
}) {
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 text-ink-faint text-xs leading-4",
        className
      )}
    >
      {tone === null ? null : <Badge.Dot tone={tone} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
