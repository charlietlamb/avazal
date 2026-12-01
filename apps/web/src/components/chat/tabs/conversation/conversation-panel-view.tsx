import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { CanvasTab } from "@/components/chat/tabs/canvas/canvas-tab";
import { FilesPanel } from "@/components/chat/tabs/files-panel";
import { TabActionsPortal } from "@/components/chat/tabs/tab-actions-portal";
import { TasksTab } from "@/components/tasks/tasks-tab";
import { ViewableTabActions } from "@/viewables/viewable-tab-actions";

export function ConversationPanelView({
  conversation,
  panel,
}: {
  readonly conversation: Conversation;
  readonly panel: Exclude<ConversationPanel, { readonly kind: "messages" }>;
}) {
  switch (panel.kind) {
    case "files":
      return <FilesPanel conversation={conversation} />;
    case "canvas":
      return (
        <CanvasTab
          conversation={conversation}
          fileId={panel.fileId}
          key={panel.fileId}
        />
      );
    default:
      return (
        <>
          <TabActionsPortal>
            <ViewableTabActions id={`list_${panel.fileId}`} />
          </TabActionsPortal>
          <TasksTab
            conversation={conversation}
            fileId={panel.fileId}
            key={panel.fileId}
          />
        </>
      );
  }
}
