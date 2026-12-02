import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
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
import { ago } from "@avazal/ui/lib/time/time-label";
import type { ReactNode } from "react";
import { CanvasTab } from "@/components/chat/tabs/canvas/canvas-tab";
import { TaskItemPane } from "@/panes/lazy-panes";
import { referenceStatus } from "@/tasks/todo-status";
import { ArtifactBody } from "@/viewables/artifacts/artifact-body";
import { memberArtifact } from "@/viewables/artifacts/artifact-content";
import { artifactMeta } from "@/viewables/artifacts/artifact-meta";
import { ListDocument } from "@/viewables/list-document";
import { VIEWABLE_KINDS } from "@/viewables/viewable-kinds";

type ViewableBody =
  | {
      readonly conversationId: ConversationId;
      readonly render: (conversation: Conversation) => ReactNode;
      readonly workspaceId: ChatWorkspaceId;
    }
  | { readonly conversationId: null; readonly render: () => ReactNode };

export interface Viewable {
  readonly body: ViewableBody;
  readonly href: string;
  readonly id: ViewableId;
  readonly kind: ViewableKind;
  readonly summary: ViewableSummary;
  readonly title: string;
  readonly workspaceId: string;
}

const chatBodyOf = (summary: ObjectSummary): ViewableBody | null => {
  if (summary._tag === "File" && summary.conversationId !== null) {
    const { fileId } = summary;
    return {
      conversationId: summary.conversationId,
      workspaceId: summary.workspaceId,
      render: (conversation) => (
        <CanvasTab conversation={conversation} fileId={fileId} />
      ),
    };
  }
  if (summary._tag !== "List" || summary.conversationId === null) {
    return null;
  }
  const { fileId, item, title } = summary;
  return {
    conversationId: summary.conversationId,
    workspaceId: summary.workspaceId,
    render: (conversation) =>
      item === null ? (
        <ListDocument
          conversation={conversation}
          fileId={fileId}
          title={title}
        />
      ) : (
        <TaskItemPane
          conversation={conversation}
          item={{ fileId, itemId: item }}
          pinned
        />
      ),
  };
};

const viewableBodyOf = (summary: ObjectSummary): ViewableBody | null =>
  summary._tag === "Artifact"
    ? {
        conversationId: null,
        render: () => <ArtifactBody artifact={memberArtifact(summary)} />,
      }
    : chatBodyOf(summary);

const kindOf = (summary: ViewableSummary): ViewableKind => {
  if (summary._tag === "Artifact") {
    return summary.kind;
  }
  if (summary._tag === "File") {
    return "canvas";
  }
  return summary.item === null ? "list" : "todo";
};

export const viewableOf = (summary: ObjectSummary): Viewable | null => {
  const id = viewableIdOf(summary);
  const body = viewableBodyOf(summary);
  if (
    id === null ||
    body === null ||
    !(
      summary._tag === "File" ||
      summary._tag === "List" ||
      summary._tag === "Artifact"
    )
  ) {
    return null;
  }
  return {
    body,
    href: viewablePath(summary.workspaceId, id),
    id,
    kind: kindOf(summary),
    summary,
    title:
      summary._tag === "List"
        ? (summary.itemTitle ?? summary.title)
        : summary.title,
    workspaceId: summary.workspaceId,
  };
};

const detailOf = (summary: ViewableSummary, now: Date) => {
  switch (summary._tag) {
    case "Artifact":
      return HARNESS_INFO[summary.harness].name;
    case "File":
      return summary.editedAt === undefined
        ? null
        : `edited ${ago(summary.editedAt, now)}`;
    case "List":
      return summary.itemTitle === undefined
        ? null
        : [summary.title, referenceStatus(summary)?.label]
            .filter(Boolean)
            .join(" · ");
    default:
      return summary satisfies never;
  }
};

export const viewableMeta = ({ kind, summary }: Viewable, now: Date) => {
  const noun =
    summary._tag === "Artifact"
      ? artifactMeta(summary.kind, summary.items)
      : VIEWABLE_KINDS[kind].noun;
  const detail = detailOf(summary, now);
  return detail === null ? noun : `${noun} · ${detail}`;
};
