import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type {
  CanvasDirectory,
  CanvasEntry,
  DirectoryKind,
} from "@avazal/schema/chat/surfaces";
import type { ComponentType } from "react";
import { validateChatSearch } from "@/chat/search/chat-search";
import type { ChatSearch } from "@/chat/view/chat-view";
import type {
  CommandMenuGroup,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import {
  BulletListIcon,
  CanvasIcon,
} from "@/components/chat/composer/frame/composer-icons";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";

export const UNTITLED_CANVAS = "Untitled canvas";
const UNTITLED_LIST = "Untitled list";

interface DirectoryLook {
  readonly heading: string;
  readonly icon: ComponentType<{ readonly className?: string }>;
  readonly noun: string;
  readonly untitled: string;
}

const LOOKS: Readonly<Record<DirectoryKind, DirectoryLook>> = {
  canvas: {
    heading: "Canvases",
    icon: CanvasIcon,
    noun: "Canvas",
    untitled: UNTITLED_CANVAS,
  },
  list: {
    heading: "Lists",
    icon: BulletListIcon,
    noun: "List",
    untitled: UNTITLED_LIST,
  },
};

export interface CanvasPlaces {
  readonly conversations: ReadonlyMap<ConversationId, Conversation>;
  readonly directory: CanvasDirectory;
  readonly open: (search: ChatSearch) => void;
  readonly titleOf: (conversation: Conversation) => string;
  readonly workspaceId: ChatWorkspaceId;
}

const entryItem = (
  { conversations, open, titleOf, workspaceId }: CanvasPlaces,
  entry: CanvasEntry
): CommandMenuItem => {
  const look = LOOKS[entry.kind];
  const label = entry.title ?? look.untitled;
  const conversation = conversations.get(entry.conversationId);
  const where = conversation === undefined ? null : titleOf(conversation);
  return {
    key:
      entry.documentId === null
        ? `${entry.kind}:${workspaceId}:${entry.fileId}`
        : recentPlaceKey({
            kind: "document",
            id: entry.documentId,
            title: label,
          }),
    label,
    hint: where === null ? look.noun : `${look.noun} in ${where}`,
    keywords: [label, where ?? "", entry.kind],
    icon: <CommandMenuIcon icon={look.icon} />,
    onSelect: () =>
      open(
        validateChatSearch({
          workspace: workspaceId,
          conversation: entry.conversationId,
          panel: `${entry.kind}:${entry.fileId}`,
        })
      ),
  };
};

export const canvasGroups = (
  places: CanvasPlaces
): readonly CommandMenuGroup[] =>
  (["canvas", "list"] as const).flatMap((kind) => {
    const entries = places.directory.canvases.filter(
      (entry) => entry.kind === kind
    );
    return entries.length === 0
      ? []
      : [
          {
            heading: LOOKS[kind].heading,
            kind: "places",
            shown: "searching",
            items: entries.map((entry) => entryItem(places, entry)),
          },
        ];
  });
