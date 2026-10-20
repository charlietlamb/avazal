import type { ReactNode } from "react";

export function SettingsGroup({
  children,
  description,
  heading: Heading = "h2",
  title,
  trailing,
}: {
  readonly children: ReactNode;
  readonly description?: ReactNode;
  readonly heading?: "h2" | "h3";
  readonly title: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex min-h-7 items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Heading className="font-medium text-[13px] text-ink leading-4">
            {title}
          </Heading>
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
