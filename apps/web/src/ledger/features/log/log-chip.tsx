import type { ReactNode } from "react";

export function LogChip({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <div
      className="flex h-5 min-w-0 items-center gap-1.25 whitespace-pre rounded-sm bg-alpha-4 px-1.5 font-medium text-ink-body text-xs/4 shadow-[inset_0_0_0_1px_var(--color-border)]"
      title={title}
    >
      {children}
    </div>
  );
}
