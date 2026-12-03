import { useEffect } from "react";
import { lazyComponent } from "@/lib/lazy-component";
import { whenIdle } from "@/lib/when-idle";

export const ConversationPanelView = lazyComponent(() =>
  import("@/components/chat/tabs/conversation/conversation-panel-view").then(
    (module) => module.ConversationPanelView
  )
);

export const TaskItemPane = lazyComponent(() =>
  import("@/components/tasks/pane/task-item-pane").then(
    (module) => module.TaskItemPane
  )
);

export const TaskItemPage = lazyComponent(() =>
  import("@/components/tasks/pane/task-item-pane").then(
    (module) => module.TaskItemPage
  )
);

export const TasksTab = lazyComponent(() =>
  import("@/components/tasks/tasks-tab").then((module) => module.TasksTab)
);

export const CanvasCommentsSplit = lazyComponent(() =>
  import("@/documents/canvas/comments/canvas-comments-split").then(
    (module) => module.CanvasCommentsSplit
  )
);

export const ObjectPane = lazyComponent(() =>
  import("@/objects/object-pane").then((module) => module.ObjectPane)
);

const PANES = [
  ConversationPanelView,
  CanvasCommentsSplit,
  TaskItemPane,
  TaskItemPage,
  ObjectPane,
];

export const preloadPanes = () => {
  for (const pane of PANES) {
    pane.preload().catch(() => undefined);
  }
};

export const usePreloadPanes = () =>
  useEffect(() => whenIdle(preloadPanes), []);
