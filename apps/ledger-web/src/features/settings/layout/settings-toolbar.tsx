import type { ReactNode } from "react";

export function SettingsToolbar({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-7 shrink-0 items-center justify-between gap-2">
      {children}
    </div>
  );
}
