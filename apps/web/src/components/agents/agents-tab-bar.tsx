import { TabBar } from "@/components/tabs/strip/tab-bar";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";
import { AGENTS_HOME_TAB } from "@/tabs/store/tab-schema";

export function AgentsTabBar() {
  const actions = useTabActions({ activeId: AGENTS_HOME_TAB.id });
  return <TabBar actions={actions} activeId={AGENTS_HOME_TAB.id} pane={null} />;
}
