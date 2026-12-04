import type { ReactNode } from "react";

export function SettingsFrameHeader({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-6">
      {children}
    </header>
  );
}
