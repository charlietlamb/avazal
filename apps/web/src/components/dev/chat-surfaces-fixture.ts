import type { Member } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { ExternalId as Id } from "@avazal/schema/chat-ids";
import type { ChatList, ListItem } from "@avazal/schema/chat-lists";
import type { ChatFile } from "@avazal/schema/chat-message";
import type {
  BookmarkList,
  CanvasDocument,
  FileEntry,
  HuddlesPage,
  MessageList,
  ProviderLink,
} from "@avazal/schema/chat-surfaces";
import { chatBoard } from "@avazal/testing/chat-boards";
import {
  conversationIdOf,
  fixtureMembers,
  fixtureMessage,
} from "@/components/dev/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat-fixtures";
import {
  LAUNCH_TRACKER_ID,
  PILOT_PLAN_ID,
} from "@/components/dev/chat-surface-tabs";

const board = chatBoard(CHAT_FIXTURE_NOW);
export const SURFACE_MEMBERS: readonly Member[] = fixtureMembers(board);

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const ago = (minutes: number) =>
  new Date(CHAT_FIXTURE_NOW.getTime() - minutes * MINUTE_MS);
const daysAgo = (days: number, hour: number, minute = 0) => {
  const at = new Date(CHAT_FIXTURE_NOW.getTime() - days * DAY_MS);
  at.setHours(hour, minute, 0, 0);
  return at;
};

const link = (path: string): ProviderLink => ({
  appUrl: `slack://open?team=T0AUTUMN&${path}`,
  webUrl: `https://autumn.slack.com/${path}`,
});

const member = (value: string) => Id.make(value);
const DESIGN = conversationIdOf("C0DESIGN");

const file = (
  id: string,
  fields: Partial<ChatFile> & Pick<ChatFile, "name">
): ChatFile => ({
  id: Id.make(id),
  title: null,
  mimeType: null,
  fileType: null,
  mode: "hosted",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
  ...fields,
});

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
    file: file(PILOT_PLAN_ID, {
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
    file: file(LAUNCH_TRACKER_ID, {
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
    file: file("F0CALLNOTES", {
      name: "call-notes.pdf",
      mimeType: "application/pdf",
      fileType: "pdf",
      size: 421_888,
    }),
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
      notesFileId: PILOT_PLAN_ID,
      replyCount: 0,
      join: null,
    },
    {
      conversationId: conversationIdOf("C0CUSTOMERS"),
      messageId: Id.make("huddle-customers"),
      startedAt: daysAgo(1, 15, 0),
      endedAt: daysAgo(1, 15, 12),
      memberIds: ["U0ANA", "U0TOM", "U0CHARLIE"].map(member),
      notesFileId: PILOT_PLAN_ID,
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
  members: SURFACE_MEMBERS,
};

const CANVAS_HTML = [
  "<h1>Northwind pilot plan</h1>",
  "<p>A six-week pilot moving Northwind from seat-based invoices to credit-based usage billing, with a dashboard their finance team can reconcile against.</p>",
  "<h2>Launch checklist</h2>",
  '<ul class="checklist">',
  '<li class="checked">Agree credit rate card with Northwind finance</li>',
  '<li class="checked">Ship invoice layout v3 to staging</li>',
  "<li>Pilot dashboard shows credits with a dollar total</li>",
  "<li>First credit-based invoice in the November run</li>",
  "</ul>",
  "<h2>Milestones</h2>",
  "<table><thead><tr><th>Milestone</th><th>Owner</th><th>Date</th></tr></thead><tbody>",
  "<tr><td>Rate card signed</td><td>Daniel Ortiz</td><td>14 Oct</td></tr>",
  "<tr><td>Dashboard beta</td><td>Maya Chen</td><td>31 Oct</td></tr>",
  "<tr><td>First credit invoice</td><td>Priya Raman</td><td>3 Nov</td></tr>",
  "</tbody></table>",
  '<p onclick="alert(1)">Questions go in <a href="https://autumn.slack.com/archives/C0DESIGN">#design</a>.<script>alert(2)</script></p>',
].join("");

export const FIXTURE_CANVAS: CanvasDocument = {
  fileId: PILOT_PLAN_ID,
  title: "Northwind pilot plan",
  html: CANVAS_HTML,
  editedBy: member("U0DANIEL"),
  editedAt: ago(120),
  link: link("docs/T0AUTUMN/F0PILOTPLAN"),
};

const STATUS = [
  { id: "progress", label: "In progress", color: "blue" },
  { id: "done", label: "Done", color: "green" },
  { id: "review", label: "In review", color: "purple" },
  { id: "todo", label: "Not started", color: null },
] as const;

const item = (
  id: string,
  title: string,
  status: (typeof STATUS)[number]["id"],
  assignee: string,
  due: string,
  comments: number
): ListItem => ({
  id: Id.make(id),
  cells: {
    item: { _tag: "Text", text: title },
    status: { _tag: "Select", optionIds: [status] },
    assignee: { _tag: "Person", memberIds: [member(assignee)] },
    due: { _tag: "Date", date: due },
    comments: { _tag: "Comments", count: comments },
  },
});

export const FIXTURE_LIST: ChatList = {
  fileId: LAUNCH_TRACKER_ID,
  title: "Q4 launch tracker",
  columns: [
    {
      id: "item",
      name: "Item",
      kind: "text",
      primary: true,
      editable: true,
      options: [],
    },
    {
      id: "status",
      name: "Status",
      kind: "select",
      primary: false,
      editable: true,
      options: STATUS.map((option) => ({ ...option })),
    },
    {
      id: "assignee",
      name: "Assignee",
      kind: "person",
      primary: false,
      editable: false,
      options: [],
    },
    {
      id: "due",
      name: "Due",
      kind: "date",
      primary: false,
      editable: true,
      options: [],
    },
    {
      id: "comments",
      name: "Comments",
      kind: "comments",
      primary: false,
      editable: false,
      options: [],
    },
  ],
  items: [
    item(
      "Rec1",
      "Credit balance on pilot dashboard",
      "progress",
      "U0MAYA",
      "2026-10-31",
      2
    ),
    item(
      "Rec2",
      "Rate card in billing settings",
      "done",
      "U0DANIEL",
      "2026-10-14",
      4
    ),
    item(
      "Rec3",
      "Invoice layout v3 to production",
      "review",
      "U0CHARLIE",
      "2026-10-28",
      1
    ),
    item("Rec4", "Usage-based pricing FAQ", "todo", "U0SARAH", "2026-11-07", 0),
    item(
      "Rec5",
      "Proration lines on test invoices",
      "done",
      "U0DANIEL",
      "2026-10-20",
      0
    ),
    item(
      "Rec6",
      "First credit-based invoice run",
      "todo",
      "U0MAYA",
      "2026-11-03",
      0
    ),
  ],
  members: SURFACE_MEMBERS,
  link: link("lists/T0AUTUMN/F0Q4TRACKER"),
};

const bookmark = (
  id: string,
  title: string,
  url: string | null,
  parentId: string | null = null
) => ({
  id: Id.make(id),
  kind: url === null ? ("folder" as const) : ("link" as const),
  title,
  url,
  emoji: null,
  iconUrl: null,
  parentId: parentId === null ? null : Id.make(parentId),
});

export const FIXTURE_BOOKMARKS: BookmarkList = {
  bookmarks: [
    bookmark("Bk1", "Pilot brief", "https://docs.autumn.dev/northwind/brief"),
    bookmark("Bk2", "Northwind docs", null),
    bookmark(
      "Bk3",
      "Rate card",
      "https://docs.autumn.dev/northwind/rates",
      "Bk2"
    ),
    bookmark(
      "Bk4",
      "Finance contacts",
      "https://docs.autumn.dev/northwind/finance",
      "Bk2"
    ),
  ],
};

const PIN_COUNT = 3;

export const fixturePins = (conversationId: ConversationId): MessageList => {
  const conversation = board.conversations.find(
    (candidate) =>
      conversationIdOf(candidate.fields.externalId) === conversationId
  );
  const messages = (conversation?.messages ?? [])
    .filter(
      (message) =>
        message.thread === null || message.thread.rootId === message.id
    )
    .slice(0, PIN_COUNT);
  return {
    messages:
      conversation === undefined
        ? []
        : messages.map((message) => fixtureMessage(conversation, message)),
    members: SURFACE_MEMBERS,
  };
};
