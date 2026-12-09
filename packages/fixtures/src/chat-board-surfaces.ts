import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { Bookmark } from "@avazal/schema/chat/surfaces";
import type { FieldValue, Task, TaskField } from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import { slackConversationUrl } from "@avazal/search/text/slack";
import {
  type BoardMessage,
  by,
  clockOf,
  id,
  plain,
  say,
  withReplies,
} from "./chat-board-builders";
import { COMPANY } from "./story";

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

const PRIORITY = { high: "3", medium: "2", low: "1" } as const;

const LAUNCH_TRACKER_FIELDS: readonly TaskField[] = [
  {
    id: TaskFieldId.make("ColItem"),
    name: "Item",
    type: { _tag: "Text" },
    role: "title",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColDone"),
    name: "Completed",
    type: { _tag: "Checkbox" },
    role: "done",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColStatus"),
    name: "Status",
    type: {
      _tag: "Choice",
      variant: "select",
      multi: false,
      options: [
        {
          id: ChoiceOptionId.make(STATUS.notStarted),
          label: "Not started",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make(STATUS.inProgress),
          label: "In progress",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make(STATUS.inReview),
          label: "In review",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make(STATUS.done),
          label: "Done",
          color: null,
          group: null,
        },
      ],
    },
    role: null,
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColAssignee"),
    name: "Assignee",
    type: { _tag: "Person", multi: true },
    role: "assignee",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColDue"),
    name: "Due",
    type: { _tag: "Date" },
    role: "due",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColPriority"),
    name: "Priority",
    type: {
      _tag: "Choice",
      variant: "priority",
      multi: false,
      options: [
        {
          id: ChoiceOptionId.make(PRIORITY.high),
          label: "High",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make(PRIORITY.medium),
          label: "Medium",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make(PRIORITY.low),
          label: "Low",
          color: null,
          group: null,
        },
      ],
    },
    role: "priority",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("ColMessage"),
    name: "Message",
    type: { _tag: "Ref", accepts: "message" },
    role: null,
    editable: false,
    system: false,
    origin: "source",
    sync: null,
  },
];

export const text = (value: string): FieldValue => ({
  _tag: "Text",
  rich: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
  },
});

const LAUNCH_CHANNEL = "C0DESIGN";
const DAY_MS = 86_400_000;

const TODAY_MS = Math.floor(Date.now() / DAY_MS) * DAY_MS;

export const dueIn = (days: number) =>
  new Date(TODAY_MS + days * DAY_MS).toISOString().slice(0, 10);

export const daysAgoAt = (days: number, hourUtc: number) =>
  new Date(TODAY_MS - days * DAY_MS + hourUtc * 3_600_000);

const LAUNCH_NOTES = {
  credit: say(
    daysAgoAt(3, 14),
    by("U0MAYA"),
    plain(
      "Pilot dashboard needs the credit balance with a dollar total beside it. Adding it to the tracker."
    )
  ),
  invoice: say(
    daysAgoAt(2, 16),
    by("U0CHARLIE"),
    plain(
      "Invoice layout v3 is on staging. Reviews welcome before it goes to production."
    )
  ),
  firstRun: say(
    daysAgoAt(1, 10),
    by("U0PRIYA"),
    plain(
      "First credit-based invoice run goes out with the next billing cycle."
    )
  ),
} as const;

export const LAUNCH_TRACKER_MESSAGES = {
  conversationId: id(LAUNCH_CHANNEL),
  messages: Object.values(LAUNCH_NOTES),
};

export const messageRef = (
  channel: string,
  note: BoardMessage
): FieldValue => ({
  _tag: "Refs",
  refs: [
    {
      kind: "message",
      url: slackConversationUrl("app", channel, note.id),
      label: null,
    },
  ],
});

interface TrackerRow {
  readonly assignee: string;
  readonly comments: number;
  readonly done: boolean;
  readonly dueInDays: number;
  readonly id: string;
  readonly message: BoardMessage | null;
  readonly priority: string;
  readonly status: string;
  readonly title: string;
}

const task = (row: TrackerRow): Task => ({
  id: id(row.id),
  values: {
    ColItem: text(row.title),
    ColDone: { _tag: "Checkbox", checked: row.done },
    ColStatus: { _tag: "Choices", ids: [row.status] },
    ColAssignee: { _tag: "People", ids: [id(row.assignee)] },
    ColDue: { _tag: "Date", date: dueIn(row.dueInDays) },
    ColPriority: { _tag: "Choices", ids: [row.priority] },
    ColMessage:
      row.message === null
        ? { _tag: "Empty" }
        : messageRef(LAUNCH_CHANNEL, row.message),
  },
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: row.comments,
  position: null,
  viewPositions: {},
});

const LAUNCH_TRACKER_TASKS: readonly Task[] = [
  {
    id: "Rec0CREDIT",
    title: "Credit balance on pilot dashboard",
    done: false,
    status: STATUS.inProgress,
    assignee: "U0MAYA",
    dueInDays: 4,
    priority: PRIORITY.high,
    message: LAUNCH_NOTES.credit,
    comments: 2,
  },
  {
    id: "Rec0RATECARD",
    title: "Rate card in billing settings",
    done: true,
    status: STATUS.done,
    assignee: "U0DANIEL",
    dueInDays: -9,
    priority: PRIORITY.medium,
    message: null,
    comments: 4,
  },
  {
    id: "Rec0INVOICE",
    title: "Invoice layout v3 to production",
    done: false,
    status: STATUS.inReview,
    assignee: "U0CHARLIE",
    dueInDays: 2,
    priority: PRIORITY.high,
    message: LAUNCH_NOTES.invoice,
    comments: 1,
  },
  {
    id: "Rec0FAQ",
    title: "Usage-based pricing FAQ",
    done: false,
    status: STATUS.notStarted,
    assignee: "U0SARAH",
    dueInDays: 10,
    priority: PRIORITY.low,
    message: null,
    comments: 0,
  },
  {
    id: "Rec0PRORATION",
    title: "Proration lines on test invoices",
    done: true,
    status: STATUS.done,
    assignee: "U0DANIEL",
    dueInDays: -3,
    priority: PRIORITY.medium,
    message: null,
    comments: 0,
  },
  {
    id: "Rec0FIRSTRUN",
    title: "First credit-based invoice run",
    done: false,
    status: STATUS.notStarted,
    assignee: "U0MAYA",
    dueInDays: 12,
    priority: PRIORITY.low,
    message: LAUNCH_NOTES.firstRun,
    comments: 0,
  },
].map(task);

export const launchTracker = {
  fileId: LAUNCH_TRACKER_FILE.id,
  title: "Q4 launch tracker",
  fields: LAUNCH_TRACKER_FIELDS,
  tasks: LAUNCH_TRACKER_TASKS,
};

export const DESIGN_BOOKMARKS: readonly Bookmark[] = [
  {
    id: id("Bk0PILOTBRIEF"),
    kind: "link",
    title: "Pilot brief",
    url: `${COMPANY.docs}/northwind-pilot`,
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

export const huddle = (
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
