import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { cn } from "@avazal/ui/lib/utils";
import { WorkspaceDemoChannel } from "@/components/landing/workspace-demo/workspace-demo-channel";
import { WorkspaceDemoDocument } from "@/components/landing/workspace-demo/workspace-demo-document";
import { WorkspaceDemoInbox } from "@/components/landing/workspace-demo/workspace-demo-inbox";
import type {
  DemoPane,
  WorkspaceScene,
} from "@/components/landing/workspace-demo/workspace-demo-script";
import { WorkspaceDemoSearch } from "@/components/landing/workspace-demo/workspace-demo-search";
import { WorkspaceDemoTodos } from "@/components/landing/workspace-demo/workspace-demo-todos";

interface PaneProps {
  readonly className?: string;
  readonly pane: DemoPane;
  readonly running: boolean;
  readonly scene: WorkspaceScene;
}

function paneContent({ pane, scene, running }: PaneProps) {
  switch (pane) {
    case "canvas":
      return <WorkspaceDemoDocument />;
    case "todos":
      return <WorkspaceDemoTodos />;
    case "inbox":
      return <WorkspaceDemoInbox />;
    case "new-tab":
      return (
        <WorkspaceDemoSearch
          key={scene}
          running={running}
          searching={scene === "search"}
        />
      );
    default:
      return (
        <WorkspaceDemoChannel
          channel={pane}
          latest={pane !== "eng" || (scene !== "dropped" && scene !== "split")}
          replied={scene === "replied" || scene === "complete"}
          running={running}
          typing={pane === "thread" && scene === "thread"}
        />
      );
  }
}

export function WorkspaceDemoPane(props: PaneProps) {
  return (
    <PanelFrame
      className={cn(
        "min-w-0 flex-1 flex-col [--pane-edge:var(--color-border)]",
        props.className
      )}
      data-demo-pane={props.pane}
    >
      {paneContent(props)}
    </PanelFrame>
  );
}
