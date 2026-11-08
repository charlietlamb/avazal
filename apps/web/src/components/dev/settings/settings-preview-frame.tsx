import type { ReactNode } from "react";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { SettingsFrame } from "@/components/settings/layout/settings-frame";

export function SettingsPreviewFrame({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <SettingsFrame page={null} user={PREVIEW_USER}>
      {children}
    </SettingsFrame>
  );
}
