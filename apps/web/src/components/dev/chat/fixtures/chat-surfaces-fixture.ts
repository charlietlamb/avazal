import { chatFile, clockOf } from "@avazal/fixtures/chat-board-builders";
import {
  DESIGN_BOOKMARKS,
  LAUNCH_TRACKER_FILE,
  launchTracker,
  PILOT_PLAN_FILE,
  pilotPlan,
} from "@avazal/fixtures/chat-board-surfaces";
import { CALL_NOTES_FILE } from "@avazal/fixtures/chat-boards";
import { ExternalId as Id } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type {
  Bookmark,
  BookmarkList,
  CanvasDocument,
  FileEntry,
  HuddlesPage,
} from "@avazal/schema/chat/surfaces";
import type { ProviderLink } from "@avazal/schema/providers/link";
import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  atHour,
  conversationIdOf,
} from "@/components/dev/chat/fixtures/chat-fixture-board";
import { FIXTURE_MEMBERS } from "@/components/dev/chat/fixtures/chat-fixture-store";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat/fixtures/chat-fixtures";

const ago = clockOf(CHAT_FIXTURE_NOW).minutesAgo;
const daysAgo = (days: number, hour: number, minute = 0) =>
  atHour(CHAT_FIXTURE_NOW, -days, hour, minute);

const link = (path: string): ProviderLink => ({
  appUrl: `slack://open?team=T0AUTUMN&${path}`,
  webUrl: `https://autumn.slack.com/${path}`,
});

const member = (value: string) => Id.make(value);
const DESIGN = conversationIdOf("C0DESIGN");

const file = (
  id: string,
  fields: Partial<ChatFile> & Pick<ChatFile, "name">
): ChatFile =>
  chatFile(id, fields.name, { title: null, fileType: null, ...fields });

const entry = (
  fields: Omit<FileEntry, "conversationId" | "messageId" | "sharedBy"> & {
    readonly conversation: string;
    readonly sharedBy: string;
  }
): FileEntry => ({
  file: fields.file,
  kind: fields.kind,
  conversationId: conversationIdOf(fields.conversation),
  messageId: Id.make(`${fields.sharedAt.getTime() / 1000}`),
  sharedBy: member(fields.sharedBy),
  sharedAt: fields.sharedAt,
});

export const FIXTURE_FILES: readonly FileEntry[] = [
  entry({
    file: file("F0INVOICE", {
      name: "Invoice layout v3.pdf",
      mimeType: "application/pdf",
      fileType: "pdf",
      size: 1_468_006,
    }),
    kind: "pdfs",
    conversation: "D0MAYA",
    sharedBy: "U0MAYA",
    sharedAt: daysAgo(0, 9, 6),
  }),
  entry({
    file: file(PILOT_PLAN_FILE.id, {
      name: "Northwind pilot plan",
      mode: "canvas",
      fileType: "canvas",
    }),
    kind: "canvases",
    conversation: "C0NORTHWIND",
    sharedBy: "U0DANIEL",
    sharedAt: daysAgo(0, 8, 40),
  }),
  entry({
    file: file(LAUNCH_TRACKER_FILE.id, {
      name: "Q4 launch tracker",
      mode: "list",
      fileType: "list",
    }),
    kind: "lists",
    conversation: "C0DESIGN",
    sharedBy: "U0PRIYA",
    sharedAt: daysAgo(1, 16, 20),
  }),
  entry({
    file: file("F0CREDITSPNG", {
      name: "pilot-dashboard-credits.png",
      mimeType: "image/png",
      fileType: "png",
      size: 412_880,
      imageSize: { width: 1440, height: 900 },
    }),
    kind: "images",
    conversation: "C0DESIGN",
    sharedBy: "U0MAYA",
    sharedAt: daysAgo(1, 11, 5),
  }),
  entry({
    file: file("F0USAGEXLSX", {
      name: "October usage export.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileType: "xlsx",
      size: 88_320,
    }),
    kind: "spreadsheets",
    conversation: "C0BILLING",
    sharedBy: "U0SARAH",
    sharedAt: daysAgo(3, 14, 30),
  }),
  entry({
    file: file("F0HARBORDOCX", {
      name: "Harbor order form.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileType: "docx",
      size: 51_200,
    }),
    kind: "documents",
    conversation: "C0CUSTOMERS",
    sharedBy: "U0ANA",
    sharedAt: daysAgo(4, 10, 0),
  }),
  entry({
    file: CALL_NOTES_FILE,
    kind: "pdfs",
    conversation: "C0DESIGN",
    sharedBy: "U0MAYA",
    sharedAt: daysAgo(0, 9, 40),
  }),
  entry({
    file: file("F0PILOTMETRICS", {
      name: "pilot-metrics.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileType: "xlsx",
      size: 90_112,
    }),
    kind: "spreadsheets",
    conversation: "C0DESIGN",
    sharedBy: "U0DANIEL",
    sharedAt: daysAgo(1, 11, 5),
  }),
  entry({
    file: file("F0MSASIGNED", {
      name: "northwind-msa-signed.pdf",
      mimeType: "application/pdf",
      fileType: "pdf",
      size: 2_516_582,
    }),
    kind: "pdfs",
    conversation: "C0DESIGN",
    sharedBy: "U0PRIYA",
    sharedAt: daysAgo(6, 15, 0),
  }),
  entry({
    file: file("F0OCTCLOSE", {
      name: "october-close.csv",
      mimeType: "text/csv",
      fileType: "csv",
      size: 34_816,
    }),
    kind: "spreadsheets",
    conversation: "C0DESIGN",
    sharedBy: "U0SARAH",
    sharedAt: daysAgo(9, 10, 30),
  }),
];

const IMAGE_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900">',
  '<rect width="1440" height="900" fill="#f4f4f5"/>',
  '<rect x="72" y="72" width="420" height="40" rx="8" fill="#18181b"/>',
  '<rect x="72" y="160" width="610" height="300" rx="20" fill="#ffffff"/>',
  '<rect x="758" y="160" width="610" height="300" rx="20" fill="#ffffff"/>',
  '<rect x="120" y="220" width="260" height="56" rx="10" fill="#1200ff"/>',
  '<rect x="806" y="220" width="200" height="56" rx="10" fill="#34d399"/>',
  '<rect x="72" y="520" width="1296" height="300" rx="20" fill="#ffffff"/>',
  '<path d="M120 760 L360 660 L600 700 L840 600 L1080 640 L1320 560" stroke="#1200ff" stroke-width="12" fill="none"/>',
  "</svg>",
].join("");

export const FIXTURE_IMAGE_HREF = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(IMAGE_SVG)}`;

export const FIXTURE_HUDDLES: HuddlesPage = {
  live: [
    {
      conversationId: DESIGN,
      messageId: Id.make("huddle-live"),
      startedAt: ago(14),
      endedAt: null,
      memberIds: ["U0MAYA", "U0DANIEL", "U0PRIYA"].map(member),
      notesFileId: null,
      replyCount: 4,
      join: link("huddle/T0AUTUMN/C0DESIGN"),
    },
  ],
  recent: [
    {
      conversationId: conversationIdOf("C0ENG"),
      messageId: Id.make("huddle-eng"),
      startedAt: daysAgo(0, 8, 0),
      endedAt: daysAgo(0, 8, 32),
      memberIds: ["U0DANIEL", "U0PRIYA", "U0TOM", "U0CHARLIE"].map(member),
      notesFileId: PILOT_PLAN_FILE.id,
      replyCount: 0,
      join: null,
    },
    {
      conversationId: conversationIdOf("C0CUSTOMERS"),
      messageId: Id.make("huddle-customers"),
      startedAt: daysAgo(1, 15, 0),
      endedAt: daysAgo(1, 15, 12),
      memberIds: ["U0ANA", "U0TOM", "U0CHARLIE"].map(member),
      notesFileId: PILOT_PLAN_FILE.id,
      replyCount: 0,
      join: null,
    },
    {
      conversationId: conversationIdOf("C0NORTHWIND"),
      messageId: Id.make("huddle-northwind"),
      startedAt: daysAgo(4, 16, 0),
      endedAt: daysAgo(4, 16, 48),
      memberIds: ["U0MAYA", "U0DANIEL", "U0CHARLIE"].map(member),
      notesFileId: null,
      replyCount: 0,
      join: null,
    },
  ],
  members: FIXTURE_MEMBERS,
};

const HOSTILE_LINE =
  '<p onclick="alert(1)">Questions go in <a href="https://autumn.slack.com/archives/C0DESIGN">#design</a>.<script>alert(2)</script></p>';

export const FIXTURE_CANVAS: CanvasDocument = {
  ...pilotPlan(CHAT_FIXTURE_NOW),
  html: pilotPlan(CHAT_FIXTURE_NOW).html + HOSTILE_LINE,
  link: link(`docs/T0AUTUMN/${PILOT_PLAN_FILE.id}`),
};

const edgeTask = (id: string, values: Task["values"]): Task => ({
  id: Id.make(id),
  values,
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
});

const EDGE_TASKS: readonly Task[] = [
  edgeTask("Rec0MENTION", {
    ColItem: {
      _tag: "Text",
      rich: {
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "MemberMention", memberId: member("U0SARAH") },
              {
                _tag: "Text",
                text: " can we ship a tool to swap customer IDs and emails for support before the November invoice run?",
              },
            ],
          },
        ],
      },
    },
    ColDone: { _tag: "Checkbox", checked: false },
    ColDue: { _tag: "Date", date: "2026-10-20" },
  }),
  edgeTask("Rec0UNTITLED", {
    ColDone: { _tag: "Checkbox", checked: false },
  }),
];

export const FIXTURE_TASKS: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: conversationIdOf("C0DESIGN"),
    fileId: LAUNCH_TRACKER_FILE.id,
  },
  title: launchTracker.title,
  fields: launchTracker.fields,
  tasks: [...launchTracker.tasks, ...EDGE_TASKS],
  members: FIXTURE_MEMBERS,
  link: link(`lists/T0AUTUMN/${LAUNCH_TRACKER_FILE.id}`),
  capabilities: { create: true, comments: "native" },
  views: [],
  defaultView: null,
};

const devBookmark = (id: string, title: string, url: string): Bookmark => ({
  id: Id.make(id),
  kind: "link",
  title,
  url,
  emoji: null,
  iconUrl: null,
  parentId: Id.make("Bk0NORTHWIND"),
});

export const FIXTURE_BOOKMARKS: BookmarkList = {
  bookmarks: [
    ...DESIGN_BOOKMARKS,
    devBookmark(
      "Bk0RATECARD",
      "Rate card",
      "https://docs.autumn.dev/northwind/rates"
    ),
    devBookmark(
      "Bk0FINANCE",
      "Finance contacts",
      "https://docs.autumn.dev/northwind/finance"
    ),
  ],
};
