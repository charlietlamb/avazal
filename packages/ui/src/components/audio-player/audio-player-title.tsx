import type { ReactNode } from "react";

export function AudioPlayerTitle({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span
      className="min-w-0 truncate font-medium text-ink-menu text-xs"
      data-audio-title=""
    >
      {children}
    </span>
  );
}
