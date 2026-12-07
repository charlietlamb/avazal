import type { ReactNode } from "react";
import { SettingsItem } from "@/ledger/features/settings/layout/settings-item";

export function SettingsEmpty({ children }: { readonly children: ReactNode }) {
  return (
    <SettingsItem className="text-ink-secondary text-label/4.5">
      {children}
    </SettingsItem>
  );
}
