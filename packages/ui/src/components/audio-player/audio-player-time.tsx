import type { ReactNode } from "react";

export function AudioPlayerTime({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span
      className="ml-auto shrink-0 pl-2 text-ink-subtle text-xs tabular-nums"
      data-audio-time=""
    >
      {children}
    </span>
  );
}
