import { HttpApiSchema } from "@effect/platform";
import { Option, Schema } from "effect";
import {
  type FieldKind,
  FieldType,
  NewListField,
  type TaskSourceRef,
} from "./tasks";

type TaskSourceProvider = "slack";

const PROVIDER: Readonly<Record<TaskSourceRef["_tag"], TaskSourceProvider>> = {
  SlackList: "slack",
};

export interface TaskListKey {
  readonly organizationId: string;
  readonly sourceListId: string;
  readonly sourceProvider: TaskSourceProvider;
  readonly sourceWorkspaceId: string;
}

export const taskListKey = (
  organizationId: string,
  ref: TaskSourceRef,
  sourceWorkspaceId: string
): TaskListKey => ({
  organizationId,
  sourceProvider: PROVIDER[ref._tag],
  sourceWorkspaceId,
  sourceListId: ref.fileId,
});

const PREFIX = "avz:";

export const TodoFieldId = Schema.transform(
  Schema.String.pipe(Schema.startsWith(PREFIX)),
  Schema.UUID,
  {
    strict: true,
    decode: (key) => key.slice(PREFIX.length),
    encode: (id) => `${PREFIX}${id}`,
  }
);

export const todoFieldKey = Schema.encodeSync(TodoFieldId);
export const todoFieldIdOf = (fieldId: string) =>
  Option.getOrUndefined(Schema.decodeOption(TodoFieldId)(fieldId));

export const TodoFieldKind = Schema.Literal(
  "text",
  "number",
  "select",
  "person",
  "date",
  "checkbox",
  "link",
  "email",
  "rating",
  "agent"
);
export type TodoFieldKind = typeof TodoFieldKind.Type;

const TODO_TYPES: ReadonlySet<FieldKind> = new Set([
  "Text",
  "Number",
  "Choice",
  "Person",
  "Date",
  "Checkbox",
  "Link",
  "Contact",
  "Rating",
  "Agent",
]);

export const TodoFieldType = FieldType.pipe(
  Schema.filter((type) => TODO_TYPES.has(type._tag), {
    message: () => "Avazal fields can't take this type",
  })
);

export const ShowIn = Schema.Union(
  Schema.Literal("all"),
  Schema.NonEmptyArray(Schema.String)
);
export type ShowIn = typeof ShowIn.Type;

export const NewTodoField = Schema.Struct({
  ...NewListField.fields,
  kind: TodoFieldKind,
  showIn: Schema.optionalWith(ShowIn, { default: () => "all" as const }),
});
export type NewTodoField = typeof NewTodoField.Type;

export const TodoFieldPatch = Schema.Struct({
  name: Schema.optional(NewListField.fields.name),
  type: Schema.optional(TodoFieldType),
  defaultVisible: Schema.optional(Schema.Boolean),
});
export type TodoFieldPatch = typeof TodoFieldPatch.Type;

export const TodoFieldVisibility = Schema.Struct({
  viewId: Schema.String,
  visible: Schema.Boolean,
});
export type TodoFieldVisibility = typeof TodoFieldVisibility.Type;

export const TodoFieldViews = Schema.Struct({
  views: Schema.Array(TodoFieldVisibility),
});

export class FieldNotFound extends Schema.TaggedError<FieldNotFound>()(
  "FieldNotFound",
  {},
  HttpApiSchema.annotations({ status: 404 })
) {}

export class FieldNameTaken extends Schema.TaggedError<FieldNameTaken>()(
  "FieldNameTaken",
  { name: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class FieldTypeLocked extends Schema.TaggedError<FieldTypeLocked>()(
  "FieldTypeLocked",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class AgentFieldExists extends Schema.TaggedError<AgentFieldExists>()(
  "AgentFieldExists",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class FieldForbidden extends Schema.TaggedError<FieldForbidden>()(
  "FieldForbidden",
  {},
  HttpApiSchema.annotations({ status: 403 })
) {}

export class FieldReadOnly extends Schema.TaggedError<FieldReadOnly>()(
  "FieldReadOnly",
  {},
  HttpApiSchema.annotations({ status: 400 })
) {}
