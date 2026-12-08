import type { ReactNode } from "react";

export function SettingsPageRoot({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="@container min-w-0 flex-1 overflow-y-auto px-(--panel-inset) @xl:py-14 py-8">
      <div className="flex max-w-160 flex-col gap-8">{children}</div>
    </div>
  );
}
