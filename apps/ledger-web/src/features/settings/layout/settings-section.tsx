import type { ReactNode } from "react";

export function SettingsSection({
  title,
  aside,
  children,
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <section className="flex flex-col">
      <header className="flex h-8 shrink-0 items-center font-medium text-ink-muted text-xs/4">
        <h2 className="grow basis-0 font-medium">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
