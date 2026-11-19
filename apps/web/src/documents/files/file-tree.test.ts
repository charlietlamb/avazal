import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  DocumentId,
  type FileNode,
  type FileSource,
} from "@avazal/schema/documents/documents";
import {
  type FileTreeItem,
  fileAncestors,
  fileTrail,
  fileTree,
  holdsNode,
  upsertNode,
} from "@/documents/files/file-tree";

const node = (
  id: `doc_${string}`,
  parent: `doc_${string}` | null,
  name: string,
  kind: FileNode["kind"] = "folder"
): FileNode => ({
  id: DocumentId.make(id),
  parentId: parent === null ? null : DocumentId.make(parent),
  name,
  kind,
  revisionId: null,
  version: 1,
  updatedAt: "2026-10-28T00:00:00Z",
});

const canvas = (
  id: `doc_${string}`,
  name: string,
  channel: string | null
): FileNode => {
  const source: FileSource = {
    provider: "slack",
    conversationId:
      channel === null ? null : ConversationId.make(`chcv_${channel}`),
    channel: channel === null ? null : { name: channel, kind: "channel" },
  };
  return { ...node(id, null, name, "file"), source };
};

const outline = (items: readonly FileTreeItem[]): unknown =>
  items.map((item) =>
    item.children.length === 0
      ? item.name
      : { [item.name]: outline(item.children) }
  );

describe("file navigation", () => {
  test("search keeps ancestors and matches Unicode names", () => {
    const nodes = [
      node("doc_root", null, "Team"),
      node("doc_child", "doc_root", "Café notes", "file"),
      node("doc_other", null, "Elsewhere"),
    ];
    expect(outline(fileTree(nodes, "CAFÉ"))).toEqual([
      { Team: ["Café notes"] },
    ]);
  });

  test("cycles and missing parents cannot hang breadcrumb rendering", () => {
    const nodes = [node("doc_a", "doc_b", "A"), node("doc_b", "doc_a", "B")];
    expect(
      fileAncestors(nodes, DocumentId.make("doc_a")).map((entry) => entry.name)
    ).toEqual(["B", "A"]);
    expect(fileAncestors(nodes, DocumentId.make("doc_missing"))).toEqual([]);
    expect(fileTree(nodes)).toEqual([]);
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
    const nodes = [
      node("doc_1", null, "roadmap.md", "file"),
      node("doc_2", null, "handbook"),
      node("doc_5", null, "item 10", "file"),
      node("doc_6", null, "item 9", "file"),
      node("doc_4", null, "customers"),
    ];
    expect(outline(fileTree(nodes))).toEqual([
      "customers",
      "handbook",
      "item 9",
      "item 10",
      "roadmap.md",
    ]);
  });

  test("Slack canvases sit under Slack and their channel", () => {
    const nodes = [
      node("doc_plan", null, "Planning"),
      canvas("doc_prd", "Bill Upfront PRD", "team"),
      canvas("doc_tool", "Invoice tooling PRD", "team"),
      canvas("doc_rate", "Rate cards", "billing"),
      canvas("doc_lost", "Unknown channel", null),
      node("doc_hand", null, "Company handbook", "file"),
    ];
    expect(outline(fileTree(nodes))).toEqual([
      "Planning",
      {
        Slack: [
          { billing: ["Rate cards"] },
          { team: ["Bill Upfront PRD", "Invoice tooling PRD"] },
          "Unknown channel",
        ],
      },
      "Company handbook",
    ]);
    expect(outline(fileTree(nodes, "prd"))).toEqual([
      { Slack: [{ team: ["Bill Upfront PRD", "Invoice tooling PRD"] }] },
    ]);
  });

  test("a canvas moved into a folder leaves the channel shelf", () => {
    const nodes = [
      node("doc_plan", null, "Planning"),
      {
        ...canvas("doc_prd", "PRD", "team"),
        parentId: DocumentId.make("doc_plan"),
      },
    ];
    expect(outline(fileTree(nodes))).toEqual([{ Planning: ["PRD"] }]);
    expect(fileTrail(nodes, DocumentId.make("doc_prd"))).toEqual([
      { key: "doc_plan", name: "Planning" },
      { key: "doc_prd", name: "PRD" },
    ]);
  });

  test("a canvas trail starts at the provider and channel", () => {
    const nodes = [canvas("doc_prd", "PRD", "team")];
    expect(
      fileTrail(nodes, DocumentId.make("doc_prd")).map((crumb) => crumb.name)
    ).toEqual(["Slack", "team", "PRD"]);
  });

  test("a shelf holding the open file reports it, but not itself", () => {
    const [slack] = fileTree([canvas("doc_prd", "PRD", "team")]);
    expect(
      slack === undefined
        ? []
        : [holdsNode(slack, DocumentId.make("doc_prd")), holdsNode(slack, null)]
    ).toEqual([true, false]);
  });
});
