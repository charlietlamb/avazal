import type { ReactNode } from "react";

export function PaneSection({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <section className="flex flex-col gap-2 border-border-subtle border-t px-4 py-3">
      <h3 className="font-medium text-ink-faint text-xs">{title}</h3>
      {children}
    </section>
  );
}
