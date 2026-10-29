import { NewTabButton } from "@/components/tabs/new-tab-button";
import { TabBar } from "@/components/tabs/tab-bar";
import { useTabActions } from "@/tabs/use-tab-actions";

export function FilesTabBar({
  activeId,
  onNew,
  onEmpty,
}: {
  readonly activeId: string | null;
  readonly onNew: () => void;
  readonly onEmpty: () => void;
}) {
  const actions = useTabActions({ activeId, onEmpty });
  return (
    <TabBar
      actions={actions}
      activeId={activeId}
      newTab={<NewTabButton label="New document" onClick={onNew} />}
      pane={null}
    />
  );
}
