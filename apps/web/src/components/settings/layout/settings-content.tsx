import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SettingsSectionSelect } from "@/components/settings/layout/settings-section-select";
import { sectionAtPath } from "@/settings/settings-sections";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import { settingsTab } from "@/tabs/store/tab-schema";

export function SettingsContent({
  children,
}: {
  readonly children: ReactNode;
}) {
  const section = useRouterState({
    select: (state) => sectionAtPath(state.location.pathname),
  });
  useEnsureTab(section === null ? null : settingsTab(section.id));
  if (section !== null && "wide" in section) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    );
  }
  return (
    <div className="@container min-w-0 flex-1 overflow-y-auto">
      <div className="@xl:px-18 px-4 @xl:py-14 py-8">
        <div className="mx-auto max-w-170">
          <div className="max-w-160">
            <SettingsSectionSelect current={section} />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
