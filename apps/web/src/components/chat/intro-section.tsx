import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function IntroSection({
  actions,
  badge,
  children,
  className,
  media,
  meta,
  title,
}: {
  readonly actions?: ReactNode;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly media: ReactNode;
  readonly meta?: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <section className={cn("flex flex-col gap-3 px-6", className)}>
      {media}
      <div className="flex flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate font-bold text-ink text-subject tracking-control">
            {title}
          </h2>
          {badge}
          {meta === undefined ? null : (
            <span className="truncate text-ink-faint text-label">{meta}</span>
          )}
        </div>
        <p className="max-w-180 text-ink-muted text-message">{children}</p>
      </div>
      {actions === undefined ? null : (
        <div className="flex flex-wrap gap-2">{actions}</div>
      )}
    </section>
  );
}
