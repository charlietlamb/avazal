import { describe, expect, test } from "bun:test";
import { DocumentId, type FileNode } from "@avazal/schema/documents/documents";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { type FileTreeItem, fileTree } from "@/documents/files/file-tree";
import { FileTreeRow } from "@/documents/files/file-tree-row";
import { withDom } from "@/testing/render-hook";

const UPDATED_AT = "2026-10-28T22:00:00.000Z";

type NodeId = `doc_${string}`;

const node = (
  id: NodeId,
  parentId: NodeId | null,
  kind: FileNode["kind"]
): FileNode => ({
  id: DocumentId.make(id),
  parentId: parentId === null ? null : DocumentId.make(parentId),
  name: id,
  kind,
  revisionId: null,
  version: 1,
  updatedAt: UPDATED_AT,
});

const FOLDER_ID = "doc_customers";
const NODES = [
  node(FOLDER_ID, null, "folder"),
  node("doc_pilot", "doc_customers", "file"),
  node("doc_harbor", "doc_customers", "file"),
  node("doc_roadmap", null, "file"),
];
const FOLDER = fileTree(NODES).find(
  (item) => item.key === FOLDER_ID
) as FileTreeItem;

const renderTree = () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient();
  const show = (active: NodeId) =>
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <ul>
            <FileTreeRow
              active={DocumentId.make(active)}
              item={FOLDER}
              onSelect={() => undefined}
            />
          </ul>
        </QueryClientProvider>
      )
    );
  const folder = () => host.querySelector("button");
  return { folder, show, unmount: () => act(() => root.unmount()) };
};

describe("file tree folder", () => {
  test("collapses on click while it holds the open document, and reveals it on the next navigation", () =>
    withDom(async () => {
      const tree = renderTree();
      await tree.show("doc_pilot");
      expect(tree.folder()?.getAttribute("aria-expanded")).toBe("true");
      await act(() => tree.folder()?.click());
      expect(tree.folder()?.getAttribute("aria-expanded")).toBe("false");
      await tree.show("doc_pilot");
      expect(tree.folder()?.getAttribute("aria-expanded")).toBe("false");
      await tree.show("doc_harbor");
      expect(tree.folder()?.getAttribute("aria-expanded")).toBe("true");
      await tree.unmount();
    }));
});
