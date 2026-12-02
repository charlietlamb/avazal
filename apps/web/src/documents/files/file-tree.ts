import type { ConversationKind } from "@avazal/schema/chat/chat";
import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { upsertById } from "@/lib/replace-by-id";

export type FilePlace = "file" | "folder" | "provider" | ConversationKind;

export interface FileTreeItem {
  readonly children: readonly FileTreeItem[];
  readonly key: string;
  readonly name: string;
  readonly node: FileNode | null;
  readonly place: FilePlace;
}

export interface FileCrumb {
  readonly key: string;
  readonly name: string;
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = { slack: "Slack" };

interface Shelf {
  readonly key: string;
  readonly name: string;
  readonly parent: string | null;
  readonly place: FilePlace;
}

const indexNodes = (nodes: readonly FileNode[]) =>
  new Map(nodes.map((node) => [node.id, node]));

const indexedAncestors = (
  indexed: ReadonlyMap<DocumentId, FileNode>,
  id: DocumentId | null
): readonly FileNode[] => {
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

export const fileAncestors = (
  nodes: readonly FileNode[],
  id: DocumentId | null
) => indexedAncestors(indexNodes(nodes), id);

const shelvesOf = (node: FileNode): readonly Shelf[] => {
  if (node.source === undefined) {
    return [];
  }
  const provider: Shelf = {
    key: `source:${node.source.provider}`,
    name: PROVIDER_NAMES[node.source.provider] ?? node.source.provider,
    place: "provider",
    parent: null,
  };
  const { channel, conversationId } = node.source;
  return channel === null || conversationId === null
    ? [provider]
    : [
        provider,
        {
          key: `${provider.key}:${conversationId}`,
          name: channel.name,
          place: channel.kind,
          parent: provider.key,
        },
      ];
};

const placedParent = (ids: ReadonlySet<string>, node: FileNode) =>
  node.parentId !== null && ids.has(node.parentId)
    ? node.parentId
    : (shelvesOf(node).at(-1)?.key ?? null);

const crumbsOf = (chain: readonly FileNode[]): readonly FileCrumb[] => {
  const root = chain[0];
  const shelves =
    root === undefined || root.parentId !== null ? [] : shelvesOf(root);
  return [
    ...shelves.map(({ key, name }) => ({ key, name })),
    ...chain.map((node) => ({ key: node.id, name: node.name })),
  ];
};

export const buildFileTrails = (nodes: readonly FileNode[]) => {
  const indexed = indexNodes(nodes);
  return (id: DocumentId | null) => crumbsOf(indexedAncestors(indexed, id));
};

export const fileTrail = (nodes: readonly FileNode[], id: DocumentId | null) =>
  buildFileTrails(nodes)(id);

const NAME_ORDER = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const byPlaceThenName = (a: FileTreeItem, b: FileTreeItem) =>
  Number(b.place !== "file") - Number(a.place !== "file") ||
  NAME_ORDER.compare(a.name, b.name);

const matching = (
  items: readonly FileTreeItem[],
  needle: string
): readonly FileTreeItem[] =>
  items.flatMap((item) => {
    const children = matching(item.children, needle);
    return children.length > 0 || item.name.toLocaleLowerCase().includes(needle)
      ? [{ ...item, children }]
      : [];
  });

export const fileTree = (
  nodes: readonly FileNode[],
  query = ""
): readonly FileTreeItem[] => {
  const ids = new Set<string>(nodes.map((node) => node.id));
  const shelves = new Map(
    nodes.flatMap((node) =>
      node.parentId !== null && ids.has(node.parentId)
        ? []
        : shelvesOf(node).map((shelf) => [shelf.key, shelf] as const)
    )
  );
  const byParent = new Map<string | null, Shelf[]>();
  const nodeOf = new Map(nodes.map((node) => [node.id as string, node]));
  for (const entry of [
    ...shelves.values(),
    ...nodes.map((node) => ({
      key: node.id,
      name: node.name,
      place: node.kind,
      parent: placedParent(ids, node),
    })),
  ]) {
    const siblings = byParent.get(entry.parent) ?? [];
    siblings.push(entry);
    byParent.set(entry.parent, siblings);
  }
  const build = (
    parent: string | null,
    seen: ReadonlySet<string>
  ): readonly FileTreeItem[] =>
    (byParent.get(parent) ?? [])
      .filter((entry) => !seen.has(entry.key))
      .map(({ key, name, place }) => ({
        key,
        name,
        place,
        node: nodeOf.get(key) ?? null,
        children: build(key, new Set([...seen, key])),
      }))
      .toSorted(byPlaceThenName);
  const needle = query.trim().toLocaleLowerCase();
  const tree = build(null, new Set());
  return needle === "" ? tree : matching(tree, needle);
};

export const holdsNode = (item: FileTreeItem, id: DocumentId | null): boolean =>
  id !== null &&
  item.children.some((child) => child.key === id || holdsNode(child, id));

export const upsertNode = (
  nodes: readonly FileNode[],
  node: FileNode
): readonly FileNode[] =>
  upsertById(nodes, node, (item) => ({ ...item, ...node }));
