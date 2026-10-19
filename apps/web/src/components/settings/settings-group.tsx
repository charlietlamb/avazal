import type { ReactNode } from "react";

export function SettingsGroup({
  children,
  description,
  title,
  trailing,
}: {
  readonly children: ReactNode;
  readonly description?: string;
  readonly title: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-7 items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium text-[13px] text-ink leading-4">
            {title}
          </h2>
          {description ? (
            <p className="text-ink-faint text-xs leading-4">{description}</p>
          ) : null}
        </div>
        {trailing}
      </div>
      {children}
    </section>
  );
}
