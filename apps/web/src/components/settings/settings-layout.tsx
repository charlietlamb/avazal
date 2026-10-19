import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SettingsNav } from "@/components/settings/settings-nav";

export function SettingsLayout({ children }: { readonly children: ReactNode }) {
  return (
    <DashboardShell>
      <div className="flex flex-col gap-8">
        <SettingsNav />
        {children}
      </div>
    </DashboardShell>
  );
}
