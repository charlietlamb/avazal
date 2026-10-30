import { TabBar } from "@/components/tabs/tab-bar";
import { useTabActions } from "@/tabs/use-tab-actions";

export function FilesTabBar({
  activeId,
  onEmpty,
}: {
  readonly activeId: string | null;
  readonly onEmpty: () => void;
}) {
  const actions = useTabActions({ activeId, onEmpty });
  return <TabBar actions={actions} activeId={activeId} pane={null} />;
}
