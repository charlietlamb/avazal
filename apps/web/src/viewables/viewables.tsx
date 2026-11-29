import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import {
  type ViewableId,
  type ViewableKind,
  type ViewableSummary,
  viewableIdOf,
  viewablePath,
} from "@avazal/schema/refs/viewable";
import { CheckSquareIcon, type Icon, NoteIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { CanvasTab } from "@/components/chat/tabs/canvas/canvas-tab";
import { TaskItemPane } from "@/components/chat/tabs/conversation/lazy-conversation-panels";

export interface Viewable {
  readonly body: (conversation: Conversation) => ReactNode;
  readonly conversationId: ConversationId;
  readonly href: string;
  readonly id: ViewableId;
  readonly kind: ViewableKind;
  readonly summary: ViewableSummary;
  readonly title: string;
  readonly workspaceId: ChatWorkspaceId;
}

export const VIEWABLE_KINDS: {
  readonly [K in ViewableKind]: { readonly icon: Icon; readonly noun: string };
} = {
  canvas: { icon: NoteIcon, noun: "Canvas" },
  todo: { icon: CheckSquareIcon, noun: "To-do" },
};

const bodyOf = (summary: ViewableSummary) => {
  if (summary._tag === "File") {
    return (conversation: Conversation) => (
      <CanvasTab conversation={conversation} fileId={summary.fileId} />
    );
  }
  const item =
    summary.item === null
      ? null
      : { fileId: summary.fileId, itemId: summary.item };
  return item === null
    ? null
    : (conversation: Conversation) => (
        <TaskItemPane conversation={conversation} item={item} pinned />
      );
};

export const viewableOf = (summary: ObjectSummary): Viewable | null => {
  const id = viewableIdOf(summary);
  if (
    id === null ||
    !(summary._tag === "File" || summary._tag === "List") ||
    summary.conversationId === null
  ) {
    return null;
  }
  const body = bodyOf(summary);
  return body === null
    ? null
    : {
        body,
        conversationId: summary.conversationId,
        href: viewablePath(summary.workspaceId, id),
        id,
        kind: summary._tag === "File" ? "canvas" : "todo",
        summary,
        title:
          summary._tag === "List"
            ? (summary.itemTitle ?? summary.title)
            : summary.title,
        workspaceId: summary.workspaceId,
      };
};
