import { lazyComponent } from "@/lib/lazy-component";

const loadPanelView = () =>
  import("@/components/chat/tabs/conversation/conversation-panel-view");
const loadTaskItemPane = () => import("@/components/tasks/pane/task-item-pane");
const loadCommentsSplit = () =>
  import("@/documents/canvas/comments/canvas-comments-split");

export const ConversationPanelView = lazyComponent(() =>
  loadPanelView().then((module) => module.ConversationPanelView)
);

export const TaskItemPane = lazyComponent(() =>
  loadTaskItemPane().then((module) => module.TaskItemPane)
);

export const CanvasCommentsSplit = lazyComponent(() =>
  loadCommentsSplit().then((module) => module.CanvasCommentsSplit)
);

export const warmConversationPanels = () => {
  loadPanelView().catch(() => undefined);
  loadTaskItemPane().catch(() => undefined);
};
