import { describe, expect, test } from "bun:test";
import { DocumentId, type FileNode } from "@avazal/schema/documents/documents";
import {
  containsNode,
  fileAncestors,
  sortedFiles,
  upsertNode,
  visibleFiles,
} from "@/documents/files/file-tree";

const node = (
  id: `doc_${string}`,
  parent: `doc_${string}` | null,
  name: string
): FileNode => ({
  id: DocumentId.make(id),
  parentId: parent === null ? null : DocumentId.make(parent),
  name,
  kind: "folder",
  revisionId: null,
  version: 1,
  updatedAt: "2026-10-28T00:00:00Z",
});
describe("file navigation", () => {
  test("search retains ancestor folders and matches Unicode names", () => {
    const nodes = [
      node("doc_root", null, "Team"),
      node("doc_child", "doc_root", "Café notes"),
      node("doc_other", null, "Elsewhere"),
    ];
    expect(visibleFiles(nodes, "CAFÉ").map((entry) => entry.id)).toEqual([
      DocumentId.make("doc_child"),
      DocumentId.make("doc_root"),
    ]);
  });
  test("cycles and missing parents cannot hang breadcrumb rendering", () => {
    const nodes = [node("doc_a", "doc_b", "A"), node("doc_b", "doc_a", "B")];
    expect(
      fileAncestors(nodes, DocumentId.make("doc_a")).map((entry) => entry.name)
    ).toEqual(["B", "A"]);
    expect(fileAncestors(nodes, DocumentId.make("doc_missing"))).toEqual([]);
  });

  test("a newly created folder joins the list at once so it opens as a folder", () => {
    const existing = [node("doc_a", null, "a")];
    const created = node("doc_b", null, "customers");
    const renamed = { ...existing[0], name: "renamed" } as FileNode;
    expect(upsertNode(existing, created).map((item) => item.name)).toEqual([
      "a",
      "customers",
    ]);
    expect(upsertNode(existing, renamed).map((item) => item.name)).toEqual([
      "renamed",
    ]);
  });

  test("folders come first, then names in natural order", () => {
    const file = (id: `doc_${string}`, name: string): FileNode => ({
      ...node(id, null, name),
      kind: "file",
    });
    const nodes = [
      file("doc_1", "roadmap.md"),
      node("doc_2", null, "handbook"),
      file("doc_3", "Test canvas"),
      node("doc_4", null, "customers"),
      file("doc_5", "item 10"),
      file("doc_6", "item 9"),
    ];
    expect(sortedFiles(nodes).map((item) => item.name)).toEqual([
      "customers",
      "handbook",
      "item 9",
      "item 10",
      "roadmap.md",
      "Test canvas",
    ]);
  });

  test("a folder holding the open file reports it, but not itself", () => {
    const nodes = [
      node("doc_a", null, "customers"),
      node("doc_b", "doc_a", "pilot"),
    ];
    expect([
      containsNode(nodes, DocumentId.make("doc_a"), DocumentId.make("doc_b")),
      containsNode(nodes, DocumentId.make("doc_a"), DocumentId.make("doc_a")),
      containsNode(nodes, DocumentId.make("doc_b"), null),
    ]).toEqual([true, false, false]);
  });
});
