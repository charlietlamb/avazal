import { useRouterState } from "@tanstack/react-router";
import { TabBar } from "@/components/tabs/strip/tab-bar";
import { sectionAtPath } from "@/settings/settings-sections";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";
import { settingsTab } from "@/tabs/store/tab-schema";

const SETTINGS_TAB_ID = "settings";

export function SettingsTabBar() {
  const section = useRouterState({
    select: (state) => sectionAtPath(state.location.pathname)?.id ?? null,
  });
  useEnsureTab(section === null ? null : settingsTab(section));
  const actions = useTabActions({ activeId: SETTINGS_TAB_ID });
  return <TabBar actions={actions} activeId={SETTINGS_TAB_ID} pane={null} />;
}
