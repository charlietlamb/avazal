import type { Conversation } from "@avazal/schema/chat";
import type { ConversationPanel } from "@/chat/chat-view";
import { CanvasTab } from "@/components/chat/tabs/canvas-tab";
import { FilesPanel } from "@/components/chat/tabs/files-panel";
import { PinsPanel } from "@/components/chat/tabs/pins-panel";
import { TasksTab } from "@/components/tasks/tasks-tab";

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
    case "pins":
      return <PinsPanel conversation={conversation} />;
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
        <TasksTab
          conversation={conversation}
          fileId={panel.fileId}
          key={panel.fileId}
        />
      );
  }
}
