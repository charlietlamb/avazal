import { describe, expect, test } from "bun:test";
import type { CalendarEventDetail } from "@avazal/schema/calendar/api";
import { CalendarEventWireId, CalendarId } from "@avazal/schema/calendar/api";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import {
  type Document,
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import { Schema } from "effect";
import {
  canvasItem,
  documentItem,
  nodeItem,
} from "../../src/public/documents/item";
import {
  eventDetailItem,
  huddleItem,
  meetingItem,
} from "../../src/public/events/item";

const documentId = Schema.decodeUnknownSync(DocumentId);
const revisionId = Schema.decodeUnknownSync(DocumentRevisionId);
const conversationId = toConversationId("chcv_c1");

const node = (source: Document["node"]["source"]): Document["node"] => ({
  id: documentId("doc_a"),
  parentId: null,
  name: "Plan",
  kind: "file",
  revisionId: revisionId("drev_1"),
  version: 3,
  updatedAt: "2026-12-01T00:00:00.000Z",
  source,
});

const canvasSource: Document["source"] = {
  provider: "slack",
  remoteId: "F1",
  url: "https://slack.example/F1",
  canWrite: true,
};

const operation: DocumentOperation = {
  id: Schema.decodeUnknownSync(Schema.String.pipe(Schema.startsWith("dop_")))(
    "dop_1"
  ) as DocumentOperation["id"],
  documentId: documentId("doc_a"),
  state: "verified",
  nextStep: 1,
  revisionId: revisionId("drev_2"),
  updatedAt: "2026-12-01T00:01:00.000Z",
};

describe("documents carry their publish state", () => {
  const canvas = node({
    provider: "slack",
    conversationId,
    channel: null,
  });

  test("a canvas with a draft is unpublished and reports its generation", () => {
    const item = documentItem({
      node: canvas,
      markdown: "# Plan",
      draft: {
        revisionId: revisionId("drev_3"),
        baseRevisionId: revisionId("drev_1"),
        generation: 4,
        markdown: "# Plan v2",
      },
      source: canvasSource,
    });
    expect(item.source).toBe("slack");
    expect(item.conversation).toBe(conversationId);
    expect(item.publish).toEqual({
      unpublished: true,
      generation: 4,
      canWrite: true,
      operation: null,
    });
    expect(item.url).toBe("https://www.avazal.com/o/doc_a");
  });

  test("a publish operation is returned on the document", () => {
    const item = documentItem(
      { node: canvas, markdown: "", draft: null, source: canvasSource },
      { operation }
    );
    expect(item.publish).toEqual({
      unpublished: false,
      generation: 0,
      canWrite: true,
      operation,
    });
  });

  test("an Avazal document has no publish state", () => {
    const item = documentItem({
      node: node(undefined),
      markdown: "hi",
      draft: null,
      source: null,
    });
    expect(item.source).toBe("avazal");
    expect(item.publish).toBeNull();
    expect(item.markdown).toBe("hi");
  });

  test("an older revision replaces the markdown and revisionId", () => {
    const item = documentItem(
      { node: node(undefined), markdown: "new", draft: null, source: null },
      { revision: { id: revisionId("drev_0"), markdown: "old" } }
    );
    expect(item.markdown).toBe("old");
    expect(item.revisionId).toBe(revisionId("drev_0"));
  });

  test("list entries carry no content and unopened canvases use the file id", () => {
    expect(nodeItem(node(undefined)).markdown).toBeUndefined();
    const entry = canvasItem({
      kind: "canvas",
      fileId: toExternalId("F9"),
      title: "Notes",
      conversationId,
      documentId: null,
    });
    expect(entry.id).toBe("chcv_c1/F9");
    expect(entry.source).toBe("slack");
  });
});

describe("events", () => {
  const detail: CalendarEventDetail = {
    id: CalendarEventWireId.make("cevt_1"),
    calendarId: CalendarId.make("cal"),
    title: "Standup",
    time: {
      _tag: "Timed",
      start: new Date("2026-12-02T09:00:00Z"),
      end: new Date("2026-12-02T09:15:00Z"),
      timeZone: "UTC",
    },
    kind: "default",
    availability: "busy",
    status: "confirmed",
    meetingLink: null,
    calendar: { summary: "Work", color: null },
    organizer: null,
    attendees: [],
    description: "Daily",
    recurring: true,
    thread: null,
  };

  test("a calendar event links to Avazal and carries its detail", () => {
    const item = eventDetailItem(detail);
    expect(item.url).toBe("https://www.avazal.com/o/cevt_1");
    expect(item.start).toBe("2026-12-02T09:00:00.000Z");
    expect(item.allDay).toBe(false);
    expect(item.recurring).toBe(true);
  });

  test("a meeting not on the calendar has no times", () => {
    expect(meetingItem("mdrf_1", null)).toMatchObject({
      id: "mdrf_1",
      start: null,
      end: null,
    });
  });

  test("a huddle is a Slack event addressed by its message", () => {
    const item = huddleItem(
      {
        conversationId,
        messageId: toExternalId("1700000000.000100"),
        startedAt: new Date("2026-12-02T10:00:00Z"),
        endedAt: null,
        memberIds: [toExternalId("U1")],
        notesFileId: toExternalId("F2"),
        replyCount: 0,
        join: null,
      },
      true
    );
    expect(item).toMatchObject({
      id: "chcv_c1@1700000000.000100",
      source: "slack",
      live: true,
      notesFileId: "chcv_c1/F2",
    });
  });
});
