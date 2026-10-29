import type { DocumentId, FileNode } from "@avazal/schema/documents";

export const fileAncestors = (
  nodes: readonly FileNode[],
  id: DocumentId | null
): readonly FileNode[] => {
  const indexed = new Map(nodes.map((node) => [node.id, node]));
  const seen = new Set<DocumentId>();
  const result: FileNode[] = [];
  let current = id;
  while (current !== null && !seen.has(current)) {
    seen.add(current);
    const node = indexed.get(current);
    if (node === undefined) {
      break;
    }
    result.unshift(node);
    current = node.parentId;
  }
  return result;
};

export const visibleFiles = (nodes: readonly FileNode[], query: string) => {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") {
    return nodes;
  }
  const ids = new Set(
    nodes
      .filter((node) => node.name.toLocaleLowerCase().includes(needle))
      .flatMap((node) =>
        fileAncestors(nodes, node.id).map((parent) => parent.id)
      )
  );
  return nodes.filter((node) => ids.has(node.id));
};

export const upsertNode = (
  nodes: readonly FileNode[],
  node: FileNode
): readonly FileNode[] =>
  nodes.some((item) => item.id === node.id)
    ? nodes.map((item) => (item.id === node.id ? node : item))
    : [...nodes, node];
