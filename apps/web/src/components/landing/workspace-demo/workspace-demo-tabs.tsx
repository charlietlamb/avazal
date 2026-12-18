import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { ListChecksIcon } from "@phosphor-icons/react";
import { HashIcon } from "@/components/chat/chat-icons";
import { RailFileIcon, RailMailIcon } from "@/components/chat/rail/rail-icons";
import { CloseIcon, PlusIcon } from "@/components/icons/app-icons";
import type { WorkspaceScene } from "@/components/landing/workspace-demo/workspace-demo-script";
import { TabFace } from "@/components/tabs/tab-face";
import { SidebarGlyph } from "@/components/tabs/tab-icons";
import { ACTIVE_TAB, TAB, TAB_LINK } from "@/components/tabs/tab-styles";

const TABS = {
  design: { title: "design", mark: <HashIcon /> },
  eng: { title: "eng", mark: <HashIcon /> },
  "new-tab": { title: "New tab", mark: null },
  canvas: { title: "Field guide", mark: <RailFileIcon /> },
  todos: { title: "To-do", mark: <ListChecksIcon /> },
  inbox: { title: "Inbox", mark: <RailMailIcon /> },
};

function activeTab(scene: WorkspaceScene): keyof typeof TABS {
  switch (scene) {
    case "search":
      return "new-tab";
    case "new-tab":
    case "canvas":
    case "todos":
    case "inbox":
      return scene;
    case "dropped":
    case "split":
      return "eng";
    default:
      return "design";
  }
}

export function WorkspaceDemoTabs({
  scene,
  sidebar,
}: {
  readonly scene: WorkspaceScene;
  readonly sidebar: boolean;
}) {
  const active = activeTab(scene);
  const secondary = active === "design" ? "eng" : active;
  const tabs =
    scene === "design" || scene === "drag"
      ? (["design"] as const)
      : (["design", secondary] as const);
  return (
    <div className="titlebar-strip flex h-10 min-w-0 shrink-0 items-center gap-1">
      {sidebar ? null : (
        <IconButton
          aria-label="Toggle sidebar"
          className="hidden lg:inline-flex"
          look="titlebar"
        >
          <SidebarGlyph className="size-3.75" />
        </IconButton>
      )}
      {tabs.map((id) => {
        const { title, mark } = TABS[id];
        return (
          <div
            className={cn(TAB, "w-32 min-w-0", id === active && ACTIVE_TAB)}
            data-active={id === active || undefined}
            key={id}
          >
            <span className={TAB_LINK}>
              <TabFace active={id === active} mark={mark} title={title} />
            </span>
            {id === active ? (
              <CloseIcon className="size-3 shrink-0 text-icon" />
            ) : null}
          </div>
        );
      })}
      <IconButton aria-label="New tab" look="titlebar">
        <PlusIcon />
      </IconButton>
      {scene === "jump" ? <Kbd className="ml-auto shrink-0">⌘J</Kbd> : null}
    </div>
  );
}
