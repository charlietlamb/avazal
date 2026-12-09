import type { Member } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  ExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import { richTextMarkdown } from "@avazal/schema/chat/messages/rich-text-markdown";
import {
  type LinearIssue,
  type LinearIssueCreate,
  type LinearIssueUpdate,
  LinearPriority,
  type LinearStateType,
  type LinearTeam,
  type LinearUser,
  type LinearWorkspace,
} from "@avazal/schema/linear/linear";
import {
  LINEAR_FIELD,
  type LinearSourceRef,
  type LinearTaskSource,
} from "@avazal/schema/linear/linear-tasks";
import {
  ChoiceOptionId,
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
  TaskFieldId,
} from "@avazal/schema/tasks/tasks";
import type { ChoiceGroup } from "@avazal/search/tasks/choice-group";
import { Array as Arr, Option, Schema } from "effect";

const GROUP: Readonly<Record<LinearStateType, ChoiceGroup>> = {
  triage: "backlog",
  backlog: "backlog",
  unstarted: "todo",
  started: "doing",
  completed: "done",
  canceled: "canceled",
};

const PRIORITIES = ["No priority", "Urgent", "High", "Medium", "Low"];
const decodePriority = Schema.decodeUnknownOption(LinearPriority);

export const linearWorkspaceId = (workspace: LinearWorkspace) =>
  toWorkspaceId(`chws_linear_${workspace.id}`);

const field = (
  id: string,
  name: string,
  type: TaskField["type"],
  role: TaskField["role"] = null,
  editable = true
): TaskField => ({
  id: TaskFieldId.make(id),
  name,
  type,
  role,
  editable,
  system: !editable,
  origin: "source",
  sync: null,
});

const choice = (
  variant: "select" | "status" | "priority",
  options: readonly { id: string; label: string; color?: string | null }[],
  multi = false,
  group: (id: string) => ChoiceGroup | null = () => null
): TaskField["type"] => ({
  _tag: "Choice",
  variant,
  multi,
  options: options.map(({ id, label, color }) => ({
    id: ChoiceOptionId.make(id),
    label,
    color: color ?? null,
    group: group(id),
  })),
});

export const linearFields = (teams: readonly LinearTeam[]) => {
  const states = teams.flatMap((team) => team.states);
  const groups = new Map(states.map(({ id, type }) => [id, GROUP[type]]));
  const labels = Arr.dedupeWith(
    teams.flatMap((team) => team.labels),
    (a, b) => a.id === b.id
  );
  const { title, identifier, team, status, priority } = LINEAR_FIELD;
  const { assignee, due, description } = LINEAR_FIELD;
  return [
    field(title, "Title", { _tag: "Text" }, "title"),
    field(identifier, "ID", { _tag: "Text" }, null, false),
    field(
      team,
      "Team",
      choice(
        "select",
        teams.map(({ id, name }) => ({ id, label: name }))
      ),
      null,
      false
    ),
    field(
      status,
      "Status",
      choice(
        "status",
        states.map(({ id, name, color }) => ({ id, label: name, color })),
        false,
        (id) => groups.get(id) ?? null
      ),
      "status"
    ),
    field(
      priority,
      "Priority",
      choice(
        "priority",
        PRIORITIES.map((label, value) => ({ id: String(value), label }))
      ),
      "priority"
    ),
    field(assignee, "Assignee", { _tag: "Person", multi: false }, "assignee"),
    field(due, "Due date", { _tag: "Date" }, "due"),
    field(
      LINEAR_FIELD.labels,
      "Labels",
      choice(
        "select",
        labels.map(({ id, name, color }) => ({ id, label: name, color })),
        true
      )
    ),
    field(description, "Description", { _tag: "Text" }),
  ];
};

const text = (value: string | null): FieldValue =>
  value === null || value === ""
    ? EMPTY_VALUE
    : { _tag: "Text", rich: plainRichText(value) };

const choices = (ids: readonly string[]): FieldValue =>
  ids.length === 0 ? EMPTY_VALUE : { _tag: "Choices", ids };

export const linearTask = (issue: LinearIssue): Task => ({
  id: ExternalId.make(issue.id),
  values: {
    [LINEAR_FIELD.title]: text(issue.title),
    [LINEAR_FIELD.identifier]: text(issue.identifier),
    [LINEAR_FIELD.team]: choices([issue.team.id]),
    [LINEAR_FIELD.status]: choices([issue.state.id]),
    [LINEAR_FIELD.priority]: choices([String(issue.priority)]),
    [LINEAR_FIELD.assignee]:
      issue.assignee === null
        ? EMPTY_VALUE
        : { _tag: "People", ids: [ExternalId.make(issue.assignee.id)] },
    [LINEAR_FIELD.due]:
      issue.dueDate === null
        ? EMPTY_VALUE
        : { _tag: "Date", date: issue.dueDate },
    [LINEAR_FIELD.labels]: choices(issue.labels.map(({ id }) => id)),
    [LINEAR_FIELD.description]: text(issue.description),
  },
  createdAt: issue.createdAt,
  createdBy: null,
  updatedAt: issue.updatedAt,
  comments: null,
  position: null,
  viewPositions: {},
});

export const linearMember = (
  workspaceId: ChatWorkspaceId,
  user: Pick<LinearUser, "id" | "name" | "avatarUrl"> & {
    readonly email: string | null;
  }
): Member => ({
  workspaceId,
  externalId: ExternalId.make(user.id),
  orgExternalId: null,
  kind: "person",
  name: user.name,
  displayName: null,
  title: null,
  email: user.email,
  avatarUrl: user.avatarUrl,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const linkPath = (ref: LinearSourceRef, teams: readonly LinearTeam[]) => {
  switch (ref._tag) {
    case "LinearTeam":
      return `team/${teams.find(({ id }) => id === ref.teamId)?.key ?? ""}/all`;
    case "LinearView":
      return `view/${ref.viewId}`;
    default:
      return "my-issues/assigned";
  }
};

interface LinearSourceInput {
  readonly issues: readonly LinearIssue[];
  readonly ref: LinearSourceRef;
  readonly teams: readonly LinearTeam[];
  readonly title: string;
  readonly truncated: boolean;
  readonly workspace: LinearWorkspace;
}

export const linearTaskSource = ({
  workspace,
  ref,
  title,
  teams,
  issues,
  truncated,
}: LinearSourceInput): LinearTaskSource => {
  const workspaceId = linearWorkspaceId(workspace);
  const shown =
    ref._tag === "LinearTeam"
      ? teams.filter(({ id }) => id === ref.teamId)
      : teams.filter(({ id }) => issues.some((issue) => issue.team.id === id));
  const path = `${workspace.urlKey}/${linkPath(ref, teams)}`;
  return {
    ref,
    title,
    fields: linearFields(shown),
    tasks: issues.map(linearTask),
    members: Arr.dedupeWith(
      [
        ...shown.flatMap((team) => team.members),
        ...issues.flatMap(({ assignee }) =>
          assignee === null ? [] : [assignee]
        ),
      ],
      (a, b) => a.id === b.id
    ).map((user) => linearMember(workspaceId, user)),
    link: {
      appUrl: `linear://${path}`,
      webUrl: `https://linear.app/${path}`,
    },
    capabilities: { create: true, comments: "native" },
    views: [],
    defaultView: null,
    truncated,
  };
};

const firstId = (value: FieldValue) =>
  value._tag === "Choices" ? Option.fromNullable(value.ids[0]) : Option.none();

const clearOrSet = (
  value: FieldValue,
  cleared: LinearIssueUpdate,
  set: (value: FieldValue) => Option.Option<LinearIssueUpdate>
): Option.Option<LinearIssueUpdate> =>
  value._tag === "Empty" ? Option.some(cleared) : set(value);

export const linearEdit = (
  fieldId: string,
  value: FieldValue
): Option.Option<LinearIssueUpdate> => {
  switch (fieldId) {
    case LINEAR_FIELD.title: {
      const title = value._tag === "Text" ? plainText(value.rich).trim() : "";
      return title === "" ? Option.none() : Option.some({ title });
    }
    case LINEAR_FIELD.description:
      return clearOrSet(value, { description: null }, (set) =>
        set._tag === "Text"
          ? Option.some({ description: richTextMarkdown(set.rich) || null })
          : Option.none()
      );
    case LINEAR_FIELD.status:
      return Option.map(firstId(value), (stateId) => ({ stateId }));
    case LINEAR_FIELD.priority:
      return clearOrSet(value, { priority: 0 as const }, (set) =>
        Option.flatMap(firstId(set), (id) =>
          Option.map(decodePriority(Number(id)), (priority) => ({ priority }))
        )
      );
    case LINEAR_FIELD.assignee:
      return clearOrSet(value, { assigneeId: null }, (set) =>
        set._tag === "People" && set.ids.length <= 1
          ? Option.some({ assigneeId: set.ids[0] ?? null })
          : Option.none()
      );
    case LINEAR_FIELD.due:
      return clearOrSet(value, { dueDate: null }, (set) =>
        set._tag === "Date" ? Option.some({ dueDate: set.date }) : Option.none()
      );
    case LINEAR_FIELD.labels:
      return clearOrSet(value, { labelIds: [] }, (set) =>
        set._tag === "Choices"
          ? Option.some({ labelIds: set.ids })
          : Option.none()
      );
    default:
      return Option.none();
  }
};

export const linearCreate = (
  teamId: string,
  values: Readonly<Record<string, FieldValue>>
): Option.Option<LinearIssueCreate> =>
  Option.flatMap(
    Option.all(
      Object.entries(values).flatMap(([fieldId, value]) =>
        value._tag === "Empty" ? [] : [linearEdit(fieldId, value)]
      )
    ),
    (edits) => {
      const { title, ...rest }: LinearIssueUpdate = Object.assign({}, ...edits);
      return title === undefined
        ? Option.none()
        : Option.some({ ...rest, teamId, title });
    }
  );
