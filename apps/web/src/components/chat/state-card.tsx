import type { ReactNode } from "react";

export function StateCard({
  children,
  description,
  leading,
  title,
  trailing,
}: {
  readonly children?: ReactNode;
  readonly description: ReactNode;
  readonly leading?: ReactNode;
  readonly title: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <section className="flex w-107 max-w-full flex-col gap-4 rounded-lg bg-raised p-5 ring-1 ring-border ring-inset">
      <div className="flex flex-col gap-3">
        {leading}
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-ink text-title">{title}</h2>
            {trailing}
          </div>
          <div className="text-ink-muted text-label">{description}</div>
        </div>
      </div>
      {children}
    </section>
  );
}
