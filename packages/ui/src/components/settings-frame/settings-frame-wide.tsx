import type { ReactNode } from "react";

export function SettingsFrameWide({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>;
}
