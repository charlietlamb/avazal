import { Link } from "@tanstack/react-router";
import { NewTabButton } from "@/components/tabs/new-tab-button";
import { TabBar } from "@/components/tabs/tab-bar";
import { TabFace } from "@/components/tabs/tab-face";
import { BellMark } from "@/components/tabs/tab-icons";
import { TAB } from "@/components/tabs/tab-styles";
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
      home={
        <Link className={TAB} to="/chat">
          <TabFace active={false} mark={<BellMark />} title="Activity" />
        </Link>
      }
      newTab={<NewTabButton label="New document" onClick={onNew} />}
      pane={null}
    />
  );
}
