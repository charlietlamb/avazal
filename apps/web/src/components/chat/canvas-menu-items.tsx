import type { Conversation } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import type { CanvasDirectory } from "@avazal/schema/chat-surfaces";
import { validateChatSearch } from "@/chat/chat-search";
import type { ChatSearch } from "@/chat/chat-view";
import type { CommandMenuGroup } from "@/command-menu/command-menu-types";
import { recentPlaceKey } from "@/command-menu/recent-place-key";
import { CanvasIcon } from "@/components/chat/composer/composer-icons";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";

export const UNTITLED_CANVAS = "Untitled canvas";

export interface CanvasPlaces {
  readonly conversations: ReadonlyMap<ConversationId, Conversation>;
  readonly directory: CanvasDirectory;
  readonly open: (search: ChatSearch) => void;
  readonly titleOf: (conversation: Conversation) => string;
  readonly workspaceId: ChatWorkspaceId;
}

export const canvasGroup = ({
  conversations,
  directory,
  open,
  titleOf,
  workspaceId,
}: CanvasPlaces): CommandMenuGroup => ({
  heading: "Canvases",
  kind: "places",
  shown: "searching",
  items: directory.canvases.map((canvas) => {
    const label = canvas.title ?? UNTITLED_CANVAS;
    const conversation = conversations.get(canvas.conversationId);
    const where = conversation === undefined ? null : titleOf(conversation);
    return {
      key:
        canvas.documentId === null
          ? `canvas:${workspaceId}:${canvas.fileId}`
          : recentPlaceKey({
              kind: "document",
              id: canvas.documentId,
              title: label,
            }),
      label,
      hint: where === null ? "Canvas" : `Canvas in ${where}`,
      keywords: [label, where ?? "", "canvas"],
      icon: <CommandMenuIcon icon={CanvasIcon} />,
      onSelect: () =>
        open(
          validateChatSearch({
            workspace: workspaceId,
            conversation: canvas.conversationId,
            panel: `canvas:${canvas.fileId}`,
          })
        ),
    };
  }),
});
