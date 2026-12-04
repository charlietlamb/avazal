import type { ReactNode } from "react";

export function SettingsFrameTitle({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <h1 className="font-semibold text-ink text-page tracking-heading">
      {children}
    </h1>
  );
}
