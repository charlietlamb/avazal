import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import type { ReactNode } from "react";

export function SettingsPageRoot({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <SettingsFrame>
      <div className="flex flex-col gap-8">{children}</div>
    </SettingsFrame>
  );
}
