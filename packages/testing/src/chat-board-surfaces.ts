import type { ListColumn, ListItem } from "@avazal/schema/chat-lists";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { Bookmark } from "@avazal/schema/chat-surfaces";
import {
  type BoardMessage,
  by,
  clockOf,
  id,
  plain,
  say,
  withReplies,
} from "./chat-board-builders";

type Clock = ReturnType<typeof clockOf>;

export const PILOT_PLAN_FILE: ChatFile = {
  id: id("F0PILOTPLAN"),
  name: "Northwind pilot plan",
  title: "Northwind pilot plan",
  mimeType: "text/html",
  fileType: "quip",
  mode: "canvas",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
};

export const LAUNCH_TRACKER_FILE: ChatFile = {
  id: id("F0LAUNCHLIST"),
  name: "Q4 launch tracker",
  title: "Q4 launch tracker",
  mimeType: null,
  fileType: "list",
  mode: "list",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
};

const PILOT_PLAN_HTML = [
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
  "<table>",
  "<tr><th>Milestone</th><th>Owner</th><th>Date</th></tr>",
  "<tr><td>Rate card signed</td><td>Daniel Ortiz</td><td>14 Oct</td></tr>",
  "<tr><td>Dashboard beta</td><td>Maya Chen</td><td>31 Oct</td></tr>",
  "<tr><td>First credit invoice</td><td>Priya Raman</td><td>3 Nov</td></tr>",
  "</table>",
].join("");

export const pilotPlan = (now: Date) => ({
  fileId: PILOT_PLAN_FILE.id,
  title: "Northwind pilot plan",
  html: PILOT_PLAN_HTML,
  editedBy: id("U0DANIEL"),
  editedAt: clockOf(now).minutesAgo(120),
});

const STATUS = {
  notStarted: "OptNotStarted",
  inProgress: "OptInProgress",
  inReview: "OptInReview",
  done: "OptDone",
} as const;

export const LAUNCH_TRACKER_COLUMNS: readonly ListColumn[] = [
  {
    id: "ColItem",
    name: "Item",
    kind: "text",
    primary: true,
    editable: true,
    options: [],
  },
  {
    id: "ColStatus",
    name: "Status",
    kind: "select",
    primary: false,
    editable: true,
    options: [
      { id: STATUS.notStarted, label: "Not started", color: null },
      { id: STATUS.inProgress, label: "In progress", color: null },
      { id: STATUS.inReview, label: "In review", color: null },
      { id: STATUS.done, label: "Done", color: null },
    ],
  },
  {
    id: "ColAssignee",
    name: "Assignee",
    kind: "person",
    primary: false,
    editable: true,
    options: [],
  },
  {
    id: "ColDue",
    name: "Due",
    kind: "date",
    primary: false,
    editable: true,
    options: [],
  },
  {
    id: "ColComments",
    name: "Comments",
    kind: "comments",
    primary: false,
    editable: false,
    options: [],
  },
];

const item = (
  itemId: string,
  text: string,
  status: string,
  assignee: string,
  due: string,
  comments: number
): ListItem => ({
  id: id(itemId),
  cells: {
    ColItem: { _tag: "Text", text },
    ColStatus: { _tag: "Select", optionIds: [status] },
    ColAssignee: { _tag: "Person", memberIds: [id(assignee)] },
    ColDue: { _tag: "Date", date: due },
    ColComments:
      comments === 0
        ? { _tag: "Empty" }
        : { _tag: "Comments", count: comments },
  },
});

export const LAUNCH_TRACKER_ITEMS: readonly ListItem[] = [
  item(
    "Rec0CREDIT",
    "Credit balance on pilot dashboard",
    STATUS.inProgress,
    "U0MAYA",
    "2026-10-31",
    2
  ),
  item(
    "Rec0RATECARD",
    "Rate card in billing settings",
    STATUS.done,
    "U0DANIEL",
    "2026-10-14",
    4
  ),
  item(
    "Rec0INVOICE",
    "Invoice layout v3 to production",
    STATUS.inReview,
    "U0CHARLIE",
    "2026-10-28",
    1
  ),
  item(
    "Rec0FAQ",
    "Usage-based pricing FAQ",
    STATUS.notStarted,
    "U0SARAH",
    "2026-11-07",
    0
  ),
  item(
    "Rec0PRORATION",
    "Proration lines on test invoices",
    STATUS.done,
    "U0DANIEL",
    "2026-10-20",
    0
  ),
  item(
    "Rec0FIRSTRUN",
    "First credit-based invoice run",
    STATUS.notStarted,
    "U0MAYA",
    "2026-11-03",
    0
  ),
];

export const launchTracker = {
  fileId: LAUNCH_TRACKER_FILE.id,
  title: "Q4 launch tracker",
  columns: LAUNCH_TRACKER_COLUMNS,
  items: LAUNCH_TRACKER_ITEMS,
};

export const DESIGN_BOOKMARKS: readonly Bookmark[] = [
  {
    id: id("Bk0PILOTBRIEF"),
    kind: "link",
    title: "Pilot brief",
    url: "https://www.notion.so/autumn/northwind-pilot",
    emoji: null,
    iconUrl: null,
    parentId: null,
  },
  {
    id: id("Bk0NORTHWIND"),
    kind: "folder",
    title: "Northwind docs",
    url: null,
    emoji: null,
    iconUrl: null,
    parentId: null,
  },
  {
    id: id("Bk0CONTRACT"),
    kind: "link",
    title: "Signed contract",
    url: "https://drive.google.com/northwind-contract",
    emoji: null,
    iconUrl: null,
    parentId: id("Bk0NORTHWIND"),
  },
];

const notes = (fileId: string, title: string): ChatFile => ({
  id: id(fileId),
  name: title,
  title,
  mimeType: "text/html",
  fileType: "quip",
  mode: "huddle_notes",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
});

const huddle = (
  startedAt: Date,
  host: string,
  memberIds: readonly string[],
  options: { readonly endedAt?: Date; readonly notes?: ChatFile } = {}
): BoardMessage => ({
  ...say(
    startedAt,
    by(host),
    { blocks: [] },
    {
      kind: "system",
      files: options.notes === undefined ? [] : [options.notes],
    }
  ),
  system: {
    _tag: "huddle",
    startedAt,
    endedAt: options.endedAt ?? null,
    memberIds: memberIds.map(id),
  },
});

const ended = (clock: Clock, startedMinutesAgo: number, minutes: number) => ({
  startedAt: clock.minutesAgo(startedMinutesAgo),
  endedAt: clock.minutesAgo(startedMinutesAgo - minutes),
});

export const designHuddle = (clock: Clock): readonly BoardMessage[] => {
  const startedAt = clock.minutesAgo(8);
  return withReplies(
    huddle(startedAt, "U0CHARLIE", ["U0MAYA", "U0DANIEL", "U0PRIYA"]),
    [
      say(
        clock.minutesAgo(7),
        by("U0MAYA"),
        plain("Sharing the dashboard now"),
        {
          rootAt: startedAt,
        }
      ),
      say(
        clock.minutesAgo(6),
        by("U0DANIEL"),
        plain("Credits line up with staging"),
        {
          rootAt: startedAt,
        }
      ),
      say(
        clock.minutesAgo(4),
        by("U0PRIYA"),
        plain("Hero copy draft is in the canvas"),
        {
          rootAt: startedAt,
        }
      ),
      say(
        clock.minutesAgo(2),
        by("U0MAYA"),
        plain("Let's ship the beta on the 31st"),
        {
          rootAt: startedAt,
        }
      ),
    ]
  );
};

export const engHuddle = (clock: Clock): readonly BoardMessage[] => {
  const { startedAt, endedAt } = ended(clock, 240, 32);
  return [
    huddle(
      startedAt,
      "U0CHARLIE",
      ["U0DANIEL", "U0PRIYA", "U0TOM", "U0CHARLIE"],
      {
        endedAt,
        notes: notes("F0ENGNOTES", "Huddle notes: eng"),
      }
    ),
  ];
};

export const customersHuddle = (clock: Clock): readonly BoardMessage[] => {
  const { startedAt, endedAt } = ended(clock, 1500, 12);
  return [
    huddle(startedAt, "U0CHARLIE", ["U0ANA", "U0TOM", "U0CHARLIE"], {
      endedAt,
      notes: notes("F0CUSTNOTES", "Huddle notes: customers"),
    }),
  ];
};

export const northwindHuddle = (clock: Clock): readonly BoardMessage[] => {
  const { startedAt, endedAt } = ended(clock, 4 * 1440, 48);
  return [
    huddle(
      startedAt,
      "U0CHARLIE",
      ["U0MAYA", "U0DANIEL", "U0ANA", "U0CHARLIE"],
      {
        endedAt,
      }
    ),
  ];
};
