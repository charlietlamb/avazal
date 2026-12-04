import type { ReactNode } from "react";

export function DetailSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex shrink-0 flex-col">
      <h2 className="mt-6 flex h-9 shrink-0 items-center font-medium text-ink-muted text-xs/4">
        {title}
      </h2>
      {children}
    </section>
  );
}
