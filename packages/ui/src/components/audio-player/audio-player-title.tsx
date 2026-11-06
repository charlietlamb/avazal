import type { ReactNode } from "react";

export function AudioPlayerTitle({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span
      className="truncate font-medium text-ink text-label"
      data-audio-title=""
    >
      {children}
    </span>
  );
}
