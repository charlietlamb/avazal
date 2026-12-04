import type { ReactNode } from "react";

export function SettingsFrameDescription({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <p className="text-ink-muted text-label leading-5">{children}</p>;
}
