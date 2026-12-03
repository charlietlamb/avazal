import { expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId, type FileNode } from "@avazal/schema/documents/documents";
import {
  documentCatalog,
  matchingDocuments,
} from "@/components/tasks/menus/document-catalog";

const node = (name: string, patch?: Partial<FileNode>): FileNode => ({
  id: DocumentId.make(`doc_${name}`),
  parentId: null,
  name,
  kind: "file",
  revisionId: null,
  version: 1,
  updatedAt: "2026-10-01T00:00:00Z",
  ...patch,
});

test("document search matches folder paths and Slack shelves, not folders themselves", () => {
  const folder = node("Café", { kind: "folder" });
  const nested = node("Planning", { kind: "folder", parentId: folder.id });
  const brief = node("Brief", { parentId: nested.id });
  const canvas = node("Canvas", {
    source: {
      provider: "slack",
      conversationId: ConversationId.make("chcv_team"),
      channel: { kind: "channel", name: "team" },
    },
  });
  const catalog = documentCatalog([folder, nested, brief, canvas]);
  expect(
    matchingDocuments(catalog, "CAFÉ / PLANNING").map(({ node, location }) => [
      node.name,
      location,
    ])
  ).toEqual([["Brief", "Café / Planning"]]);
  expect(
    matchingDocuments(catalog, "SLACK / TEAM").map(({ node }) => node.name)
  ).toEqual(["Canvas"]);
});

test("document search takes the eight newest matches and preserves tie order", () => {
  const tied = ["Zulu report", "Alpha report"].map((name) =>
    node(name, { updatedAt: "2026-10-28T00:00:00Z" })
  );
  const older = Array.from({ length: 8 }, (_, index) =>
    node(`Report ${index}`, {
      updatedAt: `2026-10-0${index + 1}T00:00:00Z`,
    })
  );
  const nodes = [
    node("Unrelated", { updatedAt: "2026-10-30T00:00:00Z" }),
    ...older,
    ...tied,
  ];
  const catalog = documentCatalog(nodes);
  expect(
    matchingDocuments(catalog, "report").map(({ node }) => node.name)
  ).toEqual([
    "Zulu report",
    "Alpha report",
    "Report 7",
    "Report 6",
    "Report 5",
    "Report 4",
    "Report 3",
    "Report 2",
  ]);
  expect(
    matchingDocuments(
      documentCatalog([...nodes, node("New report")]),
      "new"
    ).map(({ node }) => node.name)
  ).toEqual(["New report"]);
});
