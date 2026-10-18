import type { ReactNode } from "react";
import {
  SURFACE_BODY,
  SURFACE_FOOTER,
  SURFACE_FRAME,
} from "@avazal/ui/lib/surface";
import { cn } from "@avazal/ui/lib/utils";

export function DetailList({
  children,
  footer,
  label,
}: {
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly label: string;
}) {
  return (
    <section aria-label={label} className={cn("@container", SURFACE_FRAME)}>
      <dl className={cn("divide-y divide-border", SURFACE_BODY)}>
        {children}
      </dl>
      {footer === undefined ? null : (
        <div className={SURFACE_FOOTER}>{footer}</div>
      )}
    </section>
  );
}

export function DetailRow({
  action,
  children,
  description,
  label,
}: {
  readonly action?: ReactNode;
  readonly children?: ReactNode;
  readonly description?: string;
  readonly label: string;
}) {
  return (
    <div className="grid items-center gap-x-8 gap-y-1.5 px-4 py-3 @xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <dt className="skeleton-static flex flex-col gap-0.5">
        <span className="text-label text-muted-foreground">{label}</span>
        {description === undefined ? null : (
          <span className="text-muted-foreground/70 text-xs">
            {description}
          </span>
        )}
      </dt>
      <dd className="flex min-w-0 items-center gap-3 text-label text-foreground">
        {children === undefined ? null : (
          <div className="min-w-0 flex-1">{children}</div>
        )}
        {action === undefined ? null : (
          <div className="ml-auto shrink-0">{action}</div>
        )}
      </dd>
    </div>
  );
}
