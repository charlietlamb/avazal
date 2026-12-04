import type { ReactNode } from "react";

export function SettingsPageRoot({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 grow basis-0 justify-center pt-10">
      <div className="flex w-160 shrink-0 flex-col gap-8">{children}</div>
    </div>
  );
}
