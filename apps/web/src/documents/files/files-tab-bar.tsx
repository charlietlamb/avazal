import { TabBar } from "@/components/tabs/strip/tab-bar";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";

export function FilesTabBar({
  activeId,
}: {
  readonly activeId: string | null;
}) {
  const actions = useTabActions({ activeId });
  return <TabBar actions={actions} activeId={activeId} pane={null} />;
}
