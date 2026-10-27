import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { FileEntry } from "@avazal/schema/chat-surfaces";
import {
  emptyFilesCopy,
  type FileFilters,
  fileBadge,
  fileCount,
  fileDay,
  filterFiles,
  fitBox,
  isImageFile,
  NO_FILE_FILTERS,
  sharedInLabel,
} from "@/chat/file-kinds";

const file = (overrides: Partial<ChatFile>): ChatFile => ({
  id: ExternalId.make("F1"),
  name: "report.pdf",
  title: null,
  mimeType: "application/pdf",
  fileType: "pdf",
  mode: "hosted",
  size: 1024,
  imageSize: null,
  access: "ok",
  deletedAt: null,
  ...overrides,
});

describe("fileBadge", () => {
  test("uses the first three letters of the extension", () => {
    expect(fileBadge(file({ name: "October usage export.xlsx" }))).toBe("XLS");
    expect(fileBadge(file({ name: "Harbor order form.docx" }))).toBe("DOC");
    expect(fileBadge(file({ name: "pilot.png" }))).toBe("PNG");
  });

  test("names canvases, lists and jpegs", () => {
    expect(fileBadge(file({ name: "Pilot plan", mode: "canvas" }))).toBe("CNV");
    expect(fileBadge(file({ name: "Tracker", mode: "list" }))).toBe("LST");
    expect(fileBadge(file({ name: "photo.jpeg" }))).toBe("JPG");
  });

  test("falls back to the file type, then FILE", () => {
    expect(fileBadge(file({ name: "Untitled", fileType: "csv" }))).toBe("CSV");
    expect(fileBadge(file({ name: "Untitled", fileType: null }))).toBe("FILE");
  });
});

describe("labels", () => {
  test("empty copy names the filter", () => {
    expect(emptyFilesCopy({ ...NO_FILE_FILTERS, kind: "lists" })).toEqual({
      title: "No lists yet",
      description: "Lists shared in this conversation will show up here.",
    });
    expect(emptyFilesCopy({ ...NO_FILE_FILTERS, kind: "pdfs" }).title).toBe(
      "No PDFs yet"
    );
    expect(emptyFilesCopy({ ...NO_FILE_FILTERS, query: "deck" }).title).toBe(
      "No files match"
    );
  });

  test("filters by kind, sharer and name", () => {
    const entry = (
      id: string,
      kind: FileEntry["kind"],
      sharedBy: string
    ): FileEntry => ({
      file: file({ id: ExternalId.make(id), name: `${id}.pdf` }),
      kind,
      conversationId: null,
      messageId: null,
      sharedBy: ExternalId.make(sharedBy),
      sharedAt: new Date(0),
    });
    const entries = [
      entry("call-notes", "pdfs", "U1"),
      entry("metrics", "spreadsheets", "U2"),
    ];
    const ids = (filters: FileFilters) =>
      filterFiles(entries, filters).map((item) => String(item.file.id));
    expect(ids(NO_FILE_FILTERS)).toEqual(["call-notes", "metrics"]);
    expect(ids({ ...NO_FILE_FILTERS, kind: "pdfs" })).toEqual(["call-notes"]);
    expect(ids({ ...NO_FILE_FILTERS, sharer: ExternalId.make("U2") })).toEqual([
      "metrics",
    ]);
    expect(ids({ ...NO_FILE_FILTERS, query: "CALL" })).toEqual(["call-notes"]);
    expect(fileCount(1)).toBe("1 file");
    expect(fileCount(24)).toBe("24 files");
  });
});

const conversationOf = (
  fields: Pick<Conversation, "kind" | "name">
): Conversation => ({
  id: ConversationId.make("chcv_1"),
  workspaceId: ChatWorkspaceId.make("chws_1"),
  externalId: ExternalId.make("C1"),
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
  latestMessageAt: null,
  ...fields,
});

test("sharedInLabel names channels and calls DMs direct messages", () => {
  expect(
    sharedInLabel(conversationOf({ kind: "channel", name: "design" }))
  ).toBe("#design");
  expect(sharedInLabel(conversationOf({ kind: "dm", name: null }))).toBe(
    "Direct message"
  );
  expect(sharedInLabel(undefined)).toBeNull();
});

describe("images", () => {
  test("only live image files render inline", () => {
    expect(isImageFile(file({ mimeType: "image/png" }))).toBe(true);
    expect(isImageFile(file({}))).toBe(false);
    expect(
      isImageFile(file({ mimeType: "image/png", deletedAt: new Date(0) }))
    ).toBe(false);
  });

  test("fitBox scales down to the box and never up", () => {
    expect(
      fitBox({ width: 1440, height: 900 }, { width: 360, height: 240 })
    ).toEqual({ width: 360, height: 225 });
    expect(
      fitBox({ width: 600, height: 1200 }, { width: 360, height: 240 })
    ).toEqual({ width: 120, height: 240 });
    expect(
      fitBox({ width: 100, height: 50 }, { width: 360, height: 240 })
    ).toEqual({ width: 100, height: 50 });
  });
});

describe("fileDay", () => {
  const now = new Date("2026-10-21T12:00:00");

  test("today, yesterday, weekday, then date", () => {
    expect(fileDay(new Date("2026-10-21T09:00:00"), now)).toBe("Today");
    expect(fileDay(new Date("2026-10-20T09:00:00"), now)).toBe("Yesterday");
    expect(fileDay(new Date("2026-10-19T09:00:00"), now)).toBe("Mon");
    expect(fileDay(new Date("2026-10-02T09:00:00"), now)).toBe("2 Oct");
  });
});
