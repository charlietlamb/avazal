import type { FileNode } from "@avazal/schema/documents/documents";
import { buildFileTrails } from "@/documents/files/file-tree";

interface DocumentCandidate {
  readonly location: string;
  readonly node: FileNode;
  readonly searchable: string;
}

const SHOWN = 8;
export const documentCatalog = (nodes: readonly FileNode[]) => {
  const trail = buildFileTrails(nodes);
  return nodes
    .filter(({ kind }) => kind === "file")
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((node) => {
      const location = trail(node.id)
        .slice(0, -1)
        .map(({ name }) => name)
        .join(" / ");
      return {
        node,
        location,
        searchable: `${node.name} ${location}`.toLowerCase(),
      };
    });
};

export const matchingDocuments = (
  catalog: readonly DocumentCandidate[],
  term: string
): readonly DocumentCandidate[] => {
  const needle = term.toLowerCase();
  const matches: DocumentCandidate[] = [];
  for (const entry of catalog) {
    if (entry.searchable.includes(needle)) {
      matches.push(entry);
      if (matches.length === SHOWN) {
        break;
      }
    }
  }
  return matches;
};
