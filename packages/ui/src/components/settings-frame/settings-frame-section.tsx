import type { ReactNode } from "react";

export function SettingsFrameSection({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex flex-col gap-4">{children}</div>;
}
