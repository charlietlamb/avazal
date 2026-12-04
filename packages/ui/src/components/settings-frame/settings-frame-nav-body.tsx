import type { ReactNode } from "react";

export function SettingsFrameNavBody({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1.5 pb-4">
      {children}
    </div>
  );
}
