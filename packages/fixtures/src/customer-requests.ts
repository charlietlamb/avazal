import type { FieldValue, Task, TaskField } from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import { by, id, plain, say } from "./chat-board-builders";
import { daysAgoAt, dueIn, messageRef, text } from "./chat-board-surfaces";
import { prdPath, requestThreadPath } from "./demo-links";
import {
  CHANNELS,
  COMPANIES,
  type CompanyKey,
  external,
  MEMBERS,
  PULLS,
  pullUrl,
  REQUEST_LIST,
  REQUESTS,
  type RequestKey,
  type RequestStatus,
  type StoryRequest,
} from "./story";

const STATUSES: Record<RequestStatus, { id: string; label: string }> = {
  "not started": { id: "OptReqNotStarted", label: "Not started" },
  "in progress": { id: "OptReqInProgress", label: "In progress" },
  "in review": { id: "OptReqInReview", label: "In review" },
  done: { id: "OptReqDone", label: "Done" },
};

const PRIORITIES = {
  high: { id: "3", label: "High" },
  medium: { id: "2", label: "Medium" },
  low: { id: "1", label: "Low" },
} as const;

const COMMENTS: Record<RequestStatus, number> = {
  "not started": 0,
  "in progress": 2,
  "in review": 3,
  done: 1,
};

const entries = Object.entries(REQUESTS) as readonly [
  RequestKey,
  StoryRequest,
][];

const ordered = [...entries].sort(
  ([, a], [, b]) =>
    Number(a.status === "done") - Number(b.status === "done") ||
    a.dueInDays - b.dueInDays
);

const customers = [
  ...new Set(entries.map(([, request]) => request.customer)),
] as readonly CompanyKey[];

const customerOption = (key: CompanyKey) => ({
  id: `OptCust${key}`,
  label: COMPANIES[key].name,
});

const choice = (
  variant: "select" | "priority",
  options: readonly { id: string; label: string }[]
): TaskField["type"] => ({
  _tag: "Choice",
  variant,
  multi: false,
  options: options.map((option) => ({
    ...option,
    id: ChoiceOptionId.make(option.id),
    color: null,
    group: null,
  })),
});

const field = (
  fieldId: string,
  name: string,
  type: TaskField["type"],
  role: TaskField["role"] = null,
  editable = true
): TaskField => ({
  id: TaskFieldId.make(fieldId),
  name,
  type,
  role,
  editable,
  system: false,
  origin: "source",
  sync: null,
});

const CUSTOMER_REQUEST_FIELDS: readonly TaskField[] = [
  field("ColRequest", "Request", { _tag: "Text" }, "title"),
  field("ColDone", "Completed", { _tag: "Checkbox" }, "done"),
  field("ColStatus", "Status", choice("select", Object.values(STATUSES))),
  field("ColOwner", "Owner", { _tag: "Person", multi: false }, "assignee"),
  field("ColDue", "Due", { _tag: "Date" }, "due"),
  field(
    "ColPriority",
    "Priority",
    choice("priority", Object.values(PRIORITIES)),
    "priority"
  ),
  field(
    "ColCustomer",
    "Customer",
    choice("select", customers.map(customerOption))
  ),
  field("ColRequestedBy", "Requested by", { _tag: "Text" }),
  field(
    "ColSource",
    "Source",
    { _tag: "Ref", accepts: "message" },
    null,
    false
  ),
  field("ColEmail", "Email", { _tag: "Link" }),
  field("ColPrd", "PRD", { _tag: "Link" }),
  field("ColPr", "PR", { _tag: "Link" }),
];

const sourceNotes = entries.flatMap(([key, request], index) => {
  const { slackId } = external[request.requester];
  if (
    request.source !== "slack" ||
    request.channel === undefined ||
    slackId === null
  ) {
    return [];
  }
  const note = say(
    daysAgoAt(3 + index, 9 + (index % 8)),
    by(slackId),
    plain(
      `Hi team, a request from ${COMPANIES[request.customer].name}: ${request.title}. ${request.summary} Can you tell us where this lands on your roadmap?`
    )
  );
  return [{ key, conversationId: CHANNELS[request.channel], note }];
});

export const CUSTOMER_REQUEST_MESSAGES = sourceNotes.map(
  ({ conversationId, note }) => ({ conversationId: id(conversationId), note })
);

const link = (url: string | null): FieldValue =>
  url === null ? { _tag: "Empty" } : { _tag: "Link", url };

export const requestRowId = (key: RequestKey) => `Rec0REQ${key.toUpperCase()}`;

const taskOf = (key: RequestKey, request: StoryRequest): Task => {
  const requester = external[request.requester];
  const source = sourceNotes.find((entry) => entry.key === key);
  return {
    id: id(requestRowId(key)),
    values: {
      ColRequest: text(`${COMPANIES[request.customer].name}: ${request.title}`),
      ColDone: { _tag: "Checkbox", checked: request.status === "done" },
      ColStatus: { _tag: "Choices", ids: [STATUSES[request.status].id] },
      ColOwner: { _tag: "People", ids: [id(MEMBERS[request.owner])] },
      ColDue: { _tag: "Date", date: dueIn(request.dueInDays) },
      ColPriority: { _tag: "Choices", ids: [PRIORITIES[request.priority].id] },
      ColCustomer: {
        _tag: "Choices",
        ids: [customerOption(request.customer).id],
      },
      ColRequestedBy: text(`${requester.name}, ${requester.title}`),
      ColSource:
        source === undefined
          ? { _tag: "Empty" }
          : messageRef(source.conversationId, source.note),
      ColEmail: link(
        request.source === "email" ? requestThreadPath(key) : null
      ),
      ColPrd: link(request.prd === undefined ? null : prdPath(request.prd)),
      ColPr: link(
        request.pull === undefined ? null : pullUrl(PULLS[request.pull].number)
      ),
    },
    createdAt: null,
    createdBy: null,
    updatedAt: null,
    comments: COMMENTS[request.status] + Number(request.priority === "high"),
    position: null,
    viewPositions: {},
  };
};

export const customerRequests = {
  fileId: id(REQUEST_LIST.fileId),
  title: REQUEST_LIST.title,
  fields: CUSTOMER_REQUEST_FIELDS,
  tasks: ordered.map(([key, request]) => taskOf(key, request)),
};
