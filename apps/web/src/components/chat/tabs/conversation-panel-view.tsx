import type { Conversation } from "@avazal/schema/chat";
import type { ConversationPanel } from "@/chat/chat-view";
import { CanvasTab } from "@/components/chat/tabs/canvas-tab";
import { FilesPanel } from "@/components/chat/tabs/files-panel";
import { ListTab } from "@/components/chat/tabs/list-tab";
import { PinsPanel } from "@/components/chat/tabs/pins-panel";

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
        <ListTab
          conversation={conversation}
          fileId={panel.fileId}
          key={panel.fileId}
        />
      );
  }
}
