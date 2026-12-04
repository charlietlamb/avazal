import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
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
    return <SettingsFrame.Wide>{children}</SettingsFrame.Wide>;
  }
  return (
    <SettingsFrame>
      <SettingsSectionSelect current={section} />
      {children}
    </SettingsFrame>
  );
}
