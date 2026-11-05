import { useRouterState } from "@tanstack/react-router";
import { TabBar } from "@/components/tabs/tab-bar";
import { sectionAtPath } from "@/settings/settings-sections";
import { settingsTab } from "@/tabs/tab-schema";
import { useEnsureTab } from "@/tabs/use-ensure-tab";
import { useTabActions } from "@/tabs/use-tab-actions";

const SETTINGS_TAB_ID = "settings";

export function SettingsTabBar() {
  const section = useRouterState({
    select: (state) => sectionAtPath(state.location.pathname)?.id ?? null,
  });
  useEnsureTab(section === null ? null : settingsTab(section));
  const actions = useTabActions({ activeId: SETTINGS_TAB_ID });
  return <TabBar actions={actions} activeId={SETTINGS_TAB_ID} pane={null} />;
}
