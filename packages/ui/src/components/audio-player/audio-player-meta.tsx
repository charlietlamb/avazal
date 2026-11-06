import type { ReactNode } from "react";

export function AudioPlayerMeta({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span
      className="min-h-4 truncate text-ink-subtle text-xs tabular-nums"
      data-audio-meta=""
    >
      {children}
    </span>
  );
}
