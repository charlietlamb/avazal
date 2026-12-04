import type { ReactNode } from "react";

export function SettingsFrameActions({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex shrink-0 items-center gap-2.5">{children}</div>;
}
