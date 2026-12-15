import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function MenuIdentityHeader({
  children,
  detail,
  detailClassName,
  name,
}: {
  readonly children: ReactNode;
  readonly detail: string | null;
  readonly detailClassName?: string;
  readonly name: string;
}) {
  return (
    <div className="flex items-center gap-2.5 px-2 pt-2 pb-2.5">
      {children}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold text-ink text-sm">{name}</span>
        {detail === null ? null : (
          <span
            className={cn("truncate text-ink-muted text-xs", detailClassName)}
          >
            {detail}
          </span>
        )}
      </span>
    </div>
  );
}
