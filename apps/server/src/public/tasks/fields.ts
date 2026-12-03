import { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import { richTextMarkdown } from "@avazal/schema/chat/messages/rich-text-markdown";
import { Unsupported } from "@avazal/schema/public/errors";
import {
  type AgentSelf,
  type PublicTask,
  TaskFields,
  type TaskPerson,
} from "@avazal/schema/public/tasks";
import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldRole,
  type FieldValue,
  fieldWithRole,
  optionsOf,
  type TaskField,
  type TaskValueUpdate,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import {
  checkboxOnly,
  progressValue,
  TODO_PROGRESS_FIELD,
  TODO_PROGRESS_LABELS,
} from "@avazal/schema/tasks/todo-progress";
import { Array as Arr, Effect, Either, Option, Schema } from "effect";
import type { TaskRow } from "./model";

const Common = Schema.Struct({
  title: Schema.optional(Schema.String),
  ...TaskFields,
});
export type CommonFields = typeof Common.Type;

type Step = Either.Either<readonly TaskValueUpdate[], string>;

const MEMBER = /^chws_[^@]+@(.+)$/;
const DESCRIPTION = ["description", "notes"];
const LABELS = ["labels", "label"];

export const externalIdOf = (id: string) => MEMBER.exec(id)?.[1] ?? id;

const editable = (
  fields: readonly TaskField[],
  role: FieldRole,
  kind: FieldKind
) =>
  Option.fromNullable(fieldWithRole(fields, role)).pipe(
    Option.filter((field) => field.editable && field.type._tag === kind)
  );

const named = (
  fields: readonly TaskField[],
  names: readonly string[],
  kind: FieldKind
) =>
  Option.fromNullable(
    fields.find(
      (field) =>
        field.role === null &&
        field.type._tag === kind &&
        (names.includes(field.id.toLowerCase()) ||
          names.includes(field.name.toLowerCase()))
    )
  );

const optionNamed = (field: TaskField, wanted: string) =>
  Arr.findFirst(
    optionsOf(field),
    ({ id, label }) =>
      id === wanted || label.toLowerCase() === wanted.toLowerCase()
  );

const textValue = (text: string | null): FieldValue =>
  text === null || text === ""
    ? EMPTY_VALUE
    : { _tag: "Text", rich: plainRichText(text) };

const update = (field: TaskField, value: FieldValue): Step =>
  Either.right([{ fieldId: field.id, value }]);

const withField = (
  field: Option.Option<TaskField>,
  what: string,
  build: (field: TaskField) => Step
): Step =>
  Option.match(field, {
    onNone: () => Either.left(what),
    onSome: build,
  });

const choose = (field: TaskField, wanted: readonly string[]): Step => {
  const options = wanted.map((name) => ({
    name,
    option: optionNamed(field, name),
  }));
  const unknown = options.find(({ option }) => Option.isNone(option));
  if (unknown !== undefined) {
    return Either.left(
      `${field.name} option "${unknown.name}" (options: ${optionsOf(field)
        .map(({ label }) => label)
        .join(", ")})`
    );
  }
  return update(
    field,
    options.length === 0
      ? EMPTY_VALUE
      : {
          _tag: "Choices",
          ids: options
            .flatMap(({ option }) => Option.toArray(option))
            .map(({ id }) => id),
        }
  );
};

const done = (fields: readonly TaskField[], checked: boolean): Step => {
  if (fieldWithRole(fields, "done") !== undefined) {
    return withField(
      editable(fields, "done", "Checkbox"),
      "writable completion checkbox",
      (field) => update(field, { _tag: "Checkbox", checked })
    );
  }
  const status = editable(fields, "status", "Choice");
  const groups = checked ? ["done"] : ["todo", "backlog"];
  const option = Option.flatMap(status, (field) =>
    Option.firstSomeOf(
      groups.map((group) =>
        Arr.findFirst(
          optionsOf(field),
          (candidate) => candidate.group === group
        )
      )
    )
  );
  return Option.isSome(status) && Option.isSome(option)
    ? update(status.value, { _tag: "Choices", ids: [option.value.id] })
    : Either.left("done checkbox or status");
};

const assignees = (field: TaskField, ids: readonly string[]): Step =>
  field.type._tag === "Person" && !field.type.multi && ids.length > 1
    ? Either.left("more than one assignee")
    : update(
        field,
        ids.length === 0
          ? EMPTY_VALUE
          : {
              _tag: "People",
              ids: ids.map((id) => ExternalId.make(externalIdOf(id))),
            }
      );

const when = <T>(value: T | undefined, build: (value: T) => Step): Step =>
  value === undefined ? Either.right([]) : build(value);

const supported = (fields: readonly TaskField[]) =>
  [
    ["title", editable(fields, "title", "Text")],
    [
      "done",
      fieldWithRole(fields, "done") === undefined
        ? editable(fields, "status", "Choice")
        : editable(fields, "done", "Checkbox"),
    ],
    ["status", editable(fields, "status", "Choice")],
    ["assignees", editable(fields, "assignee", "Person")],
    ["due", editable(fields, "due", "Date")],
    ["priority", editable(fields, "priority", "Choice")],
    ["description", named(fields, DESCRIPTION, "Text")],
    ["labels", named(fields, LABELS, "Choice")],
  ]
    .filter(([, field]) => Option.isSome(field as Option.Option<TaskField>))
    .map(([name]) => name);

/* Maps the common task fields onto this list's field roles; what the list has no field for is Unsupported, naming what it does support. */
const isSelf = (value: unknown): value is AgentSelf =>
  value === null || value === "me";

const fallbackStatus = (
  row: TaskRow,
  status: string,
  checked: boolean | undefined
): Step => {
  if (
    row.list.progressEditable !== true ||
    !checkboxOnly(row.list.fields) ||
    row.task.archived ||
    row.task.work?.archived ||
    checked !== undefined ||
    taskDone(row.list.fields, row.task) !== false
  ) {
    return Either.left("status you can set on this Todo");
  }
  const wanted = status.trim().toLowerCase();
  const options = Object.entries(TODO_PROGRESS_LABELS) as [
    keyof typeof TODO_PROGRESS_LABELS,
    string,
  ][];
  const progress = options.find(
    ([id, label]) => id === wanted || label.toLowerCase() === wanted
  )?.[0];
  return wanted === "open" || progress !== undefined
    ? Either.right([
        { fieldId: TODO_PROGRESS_FIELD, value: progressValue(progress) },
      ])
    : Either.left(
        "Avazal-only status matching that value (options: In progress, Blocked, Open; use done to complete or reopen)"
      );
};

export const updatesFor = (
  fields: readonly TaskField[],
  input: CommonFields,
  row?: TaskRow
): Effect.Effect<readonly TaskValueUpdate[], Unsupported> => {
  const writable = (list: Option.Option<TaskField>) =>
    Option.filter(list, (field) => field.editable);
  const steps = [
    when(input.title, (title) =>
      withField(editable(fields, "title", "Text"), "title", (field) =>
        update(field, textValue(title))
      )
    ),
    when(input.done, (checked) => done(fields, checked)),
    when(input.status, (status) =>
      row !== undefined && row.list.source === "slack" && checkboxOnly(fields)
        ? fallbackStatus(row, status, input.done)
        : withField(editable(fields, "status", "Choice"), "status", (field) =>
            choose(field, [status])
          )
    ),
    when(input.priority, (priority) =>
      withField(editable(fields, "priority", "Choice"), "priority", (field) =>
        choose(field, priority === null ? [] : [priority])
      )
    ),
    when(input.assignees, (ids) =>
      withField(editable(fields, "assignee", "Person"), "assignee", (field) =>
        assignees(field, ids)
      )
    ),
    when(input.due, (due) =>
      withField(editable(fields, "due", "Date"), "due date", (field) =>
        update(field, due === null ? EMPTY_VALUE : { _tag: "Date", date: due })
      )
    ),
    when(input.description, (description) =>
      withField(
        writable(named(fields, DESCRIPTION, "Text")),
        "description",
        (field) => update(field, textValue(description))
      )
    ),
    when(input.labels, (labels) =>
      withField(writable(named(fields, LABELS, "Choice")), "labels", (field) =>
        choose(field, labels)
      )
    ),
  ];
  const raw = Object.entries(input.fields ?? {}).flatMap(([fieldId, value]) =>
    isSelf(value) ? [] : [{ fieldId, value }]
  );
  return Either.all(steps).pipe(
    Either.map((updates) => [...updates.flat(), ...raw]),
    Either.mapLeft(
      (what) =>
        new Unsupported({
          message: `This list has no ${what} you can set. It supports: ${supported(fields).join(", ")}, and fields by id.`,
        })
    ),
    (result) => Effect.suspend(() => result)
  );
};

export const agentSelfOf = (
  fields: readonly TaskField[],
  input: CommonFields
): Effect.Effect<Option.Option<AgentSelf>, Unsupported> => {
  const picks = Object.entries(input.fields ?? {}).filter(([, value]) =>
    isSelf(value)
  );
  const [pick] = picks;
  if (pick === undefined) {
    return Effect.succeed(Option.none());
  }
  const [fieldId, value] = pick;
  const field = fields.find((candidate) => candidate.id === fieldId);
  return picks.length === 1 && field?.type._tag === "Agent"
    ? Effect.succeed(Option.some(value as AgentSelf))
    : Effect.fail(
        new Unsupported({
          message: `"me" and null go only in this list's Agent field, not ${fieldId}.`,
        })
      );
};

export const valuesOf = (updates: readonly TaskValueUpdate[]) =>
  Object.fromEntries(
    updates
      .filter(({ value }) => value._tag !== "Empty")
      .map(({ fieldId, value }) => [fieldId, value])
  );

const labelsOf = (field: TaskField, value: FieldValue | undefined) =>
  value?._tag === "Choices"
    ? value.ids.map(
        (id) => optionsOf(field).find((option) => option.id === id)?.label ?? id
      )
    : [];

const textOf = (value: FieldValue | undefined) =>
  value?._tag === "Text" ? value.rich : undefined;

const personOf = (
  members: readonly TaskPerson[],
  external: string
): TaskPerson =>
  members.find(({ id }) => externalIdOf(id) === external) ?? {
    id: external,
    name: external,
  };

const checkboxStatus = (
  done: boolean | null,
  progress: TaskRow["task"]["progress"]
) => {
  if (done) {
    return "Completed";
  }
  return progress === undefined ? "Open" : TODO_PROGRESS_LABELS[progress];
};

/* The common fields of a task, read through its list's field roles. */
export const publicTask = (row: TaskRow): Omit<PublicTask, "work" | "undo"> => {
  const { fields, members } = row.list;
  const { values } = row.task;
  const valueAt = (field: TaskField | undefined) =>
    field === undefined ? undefined : values[field.id];
  const choice = (role: FieldRole) => {
    const field = fieldWithRole(fields, role);
    return field === undefined ? [] : labelsOf(field, valueAt(field));
  };
  const description = textOf(
    valueAt(Option.getOrUndefined(named(fields, DESCRIPTION, "Text")))
  );
  const labels = Option.getOrUndefined(named(fields, LABELS, "Choice"));
  const due = valueAt(fieldWithRole(fields, "due"));
  const people = valueAt(fieldWithRole(fields, "assignee"));
  const title = textOf(valueAt(fieldWithRole(fields, "title")));
  const done = taskDone(fields, row.task);
  const status =
    row.list.source === "slack" && checkboxOnly(fields)
      ? checkboxStatus(done, row.task.progress)
      : (choice("status")[0] ?? null);
  return {
    id: row.id,
    url: row.url,
    source: row.list.source,
    list: row.list.id,
    title: title === undefined ? "" : plainText(title),
    done,
    status,
    assignees:
      people?._tag === "People"
        ? people.ids.map((id) => personOf(members, id))
        : [],
    due: due?._tag === "Date" ? due.date : null,
    priority: choice("priority")[0] ?? null,
    description:
      description === undefined ? null : richTextMarkdown(description),
    labels: labels === undefined ? [] : labelsOf(labels, valueAt(labels)),
    fields: values,
    comments: row.task.comments,
    updatedAt: row.task.updatedAt,
  };
};
