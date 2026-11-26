import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { canvasCommentsQuery } from "@/documents/canvas/comments/canvas-comments-query";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

const NO_THREADS: readonly CanvasCommentThread[] = [];

export interface CanvasCommentsTarget {
  readonly conversation: Conversation;
  readonly key: TaskSourceKey;
}

export type CommentsPane =
  | { readonly view: "all" }
  | { readonly view: "new"; readonly block: string }
  | { readonly view: "thread"; readonly threadId: ExternalId };

export function useCanvasComments(target: CanvasCommentsTarget) {
  const backend = useSurfacesBackend();
  const query = useQuery(canvasCommentsQuery(backend, target.key));
  const [pane, setPane] = useState<CommentsPane | null>(null);
  const threads = query.data?.threads ?? NO_THREADS;
  return {
    target,
    threads,
    loading: query.isPending,
    failed: query.isError && query.data === undefined,
    retry: () => query.refetch(),
    pane,
    activeId: pane?.view === "thread" ? pane.threadId : null,
    start: (block: string) => setPane({ view: "new", block }),
    open: (threadId: ExternalId) => setPane({ view: "thread", threadId }),
    showAll: () => setPane({ view: "all" }),
    toggle: () => setPane((open) => (open === null ? { view: "all" } : null)),
    close: () => setPane(null),
  };
}

export type CanvasComments = ReturnType<typeof useCanvasComments>;
