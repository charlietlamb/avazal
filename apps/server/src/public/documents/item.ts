import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import type {
  Document,
  DocumentRevisionId,
  FileNode,
} from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import type { PublicDocument } from "@avazal/schema/public/documents";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import type { DocumentWorkItem } from "@avazal/schema/tasks/work-documents";
import { Array as Arr, Option } from "effect";

export const isCanvas = (node: FileNode) => node.source?.provider === "slack";

export const nodeItem = (node: FileNode): PublicDocument => ({
  id: node.id,
  url: objectUrl(node.id),
  source: isCanvas(node) ? "slack" : "avazal",
  title: node.name,
  kind: node.kind,
  parentId: node.parentId,
  revisionId: node.revisionId,
  version: node.version,
  updatedAt: node.updatedAt,
  conversation: node.source?.conversationId ?? null,
});

export const canvasItem = (entry: CanvasEntry): PublicDocument => ({
  id: entry.documentId ?? `${entry.conversationId}/${entry.fileId}`,
  url: objectUrl(entry.documentId ?? entry.conversationId),
  source: "slack",
  title: entry.title ?? "",
  kind: "file",
  parentId: null,
  revisionId: null,
  version: null,
  updatedAt: null,
  conversation: entry.conversationId,
});

export const foldersOf = (nodes: readonly FileNode[], node: FileNode) => {
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  return Arr.unfold(node.parentId, (id) =>
    Option.fromNullable(id === null ? undefined : byId.get(id)).pipe(
      Option.map((folder) => [folder, folder.parentId] as const)
    )
  ).toReversed();
};

export interface DocumentContext {
  readonly folders: readonly FileNode[];
  readonly workItems: readonly DocumentWorkItem[];
}

export interface ReadExtras {
  readonly context?: DocumentContext;
  readonly operation?: DocumentOperation | null;
  readonly revision?: {
    readonly id: DocumentRevisionId;
    readonly markdown: string;
  };
}

export const documentItem = (
  document: Document,
  { context, operation, revision }: ReadExtras = {}
): PublicDocument => {
  const { source, draft } = document;
  return {
    ...nodeItem(document.node),
    source: source?.provider === "slack" ? "slack" : "avazal",
    revisionId: revision?.id ?? document.node.revisionId,
    markdown: revision?.markdown ?? document.markdown,
    draft,
    publish:
      source === null
        ? null
        : {
            unpublished: draft !== null,
            generation: draft?.generation ?? 0,
            canWrite: source.canWrite,
            operation: operation ?? null,
          },
    ...(context === undefined ? {} : { context }),
  };
};
