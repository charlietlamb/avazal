import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SettingsSectionSelect } from "@/components/settings/settings-section-select";
import { sectionAtPath } from "@/settings/settings-sections";

export function SettingsContent({
  children,
}: {
  readonly children: ReactNode;
}) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  return (
    <div className="min-w-0 flex-1 overflow-y-auto px-4 py-8 sm:px-[72px] sm:py-14">
      <div className="mx-auto max-w-[680px]">
        <SettingsSectionSelect current={sectionAtPath(pathname)} />
        {children}
      </div>
    </div>
  );
}
