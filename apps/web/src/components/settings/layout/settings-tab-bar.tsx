import { TabBar } from "@/components/tabs/strip/tab-bar";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";

const SETTINGS_TAB_ID = "settings";

export function SettingsTabBar() {
  const actions = useTabActions({ activeId: SETTINGS_TAB_ID });
  return <TabBar actions={actions} activeId={SETTINGS_TAB_ID} pane={null} />;
}
