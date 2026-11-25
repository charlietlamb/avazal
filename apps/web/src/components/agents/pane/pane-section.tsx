import type { ReactNode } from "react";

export function PaneSection({
  children,
  meta,
  title,
}: {
  readonly children: ReactNode;
  readonly meta?: ReactNode;
  readonly title: string;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h3 className="flex items-center justify-between font-medium text-ink-faint text-xs leading-4">
        {title}
        {meta === undefined ? null : (
          <span className="font-normal text-ink-subtle tabular-nums">
            {meta}
          </span>
        )}
      </h3>
      {children}
    </section>
  );
}
