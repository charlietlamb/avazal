import type { ReactNode } from "react";

export function SettingsFrameHeading({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex min-w-0 flex-col gap-0.5">{children}</div>;
}
