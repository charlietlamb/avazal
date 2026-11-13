import { PaneToggleButton } from "@/components/shell/pane-toggle";
import { TabBar } from "@/components/tabs/strip/tab-bar";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";
import { AGENTS_HOME_TAB } from "@/tabs/store/tab-schema";

export function AgentsTabBar({
  onTogglePane,
  paneOpen,
}: {
  readonly onTogglePane: () => void;
  readonly paneOpen: boolean;
}) {
  const actions = useTabActions({ activeId: AGENTS_HOME_TAB.id });
  return (
    <TabBar
      actions={actions}
      activeId={AGENTS_HOME_TAB.id}
      pane={<PaneToggleButton onToggle={onTogglePane} open={paneOpen} />}
    />
  );
}
