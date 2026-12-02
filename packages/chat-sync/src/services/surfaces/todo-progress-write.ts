import { Rejected } from "@avazal/chat/domain/errors";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type FieldValue,
  type Task,
  type TaskField,
  type TodoProgress,
  type TodoProgressRevision,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import { checkboxOnly, progressOf } from "@avazal/schema/tasks/todo-progress";
import { Clock, Effect } from "effect";
import type { WriteError } from "../writes/write-context";

const SLACK_REVISION_SETTLE_MS = 1000;
const stale = new Rejected({
  reason: "This Todo changed; read it again before setting progress",
});

interface ProgressWrite {
  readonly expectedRevision: TodoProgressRevision | undefined;
  readonly fetch: Effect.Effect<
    { readonly fields: readonly TaskField[]; readonly task: Task },
    WriteError
  >;
  readonly itemId: ExternalId;
  readonly list: Effect.Effect<TaskContent, WriteError>;
  readonly value: FieldValue;
  readonly write: (
    revision: Date,
    progress: TodoProgress | undefined,
    version: number
  ) => Effect.Effect<boolean>;
}

const settled = (at: Date) =>
  Effect.map(
    Clock.currentTimeMillis,
    (now) => at.getTime() + SLACK_REVISION_SETTLE_MS <= now
  );

const confirmCurrent = (fetch: ProgressWrite["fetch"], revision: Date) =>
  Effect.gen(function* () {
    const { fields, task } = yield* fetch;
    if (!checkboxOnly(fields) || taskDone(fields, task) !== false) {
      return yield* new Rejected({
        reason: "Avazal progress requires an open checkbox-only Todo",
      });
    }
    if (
      task.updatedAt?.getTime() !== revision.getTime() ||
      !(yield* settled(revision))
    ) {
      return yield* stale;
    }
    return task;
  });

export const updateTodoProgress = ({
  fetch,
  itemId,
  value,
  expectedRevision,
  list,
  write,
}: ProgressWrite) =>
  Effect.gen(function* () {
    const next = progressOf(value);
    if (value._tag !== "Empty" && next === undefined) {
      return yield* new Rejected({
        reason: "Choose In progress, Blocked, or Open",
      });
    }
    const { tasks, fields } = yield* list;
    const listed = tasks.find((task) => task.id === itemId);
    if (!listed?.updatedAt || listed.archived || !checkboxOnly(fields)) {
      return yield* new Rejected({
        reason:
          "Avazal progress requires an active checkbox-only Todo with a Slack revision",
      });
    }
    const revision = listed.updatedAt;
    if (
      expectedRevision !== undefined &&
      expectedRevision.sourceAt !== revision.toISOString()
    ) {
      return yield* stale;
    }
    if (!(yield* settled(revision))) {
      yield* Effect.sleep(SLACK_REVISION_SETTLE_MS);
    }
    const task = yield* confirmCurrent(fetch, revision);
    if (
      !(yield* write(
        revision,
        next,
        expectedRevision?.version ?? listed.progressVersion ?? 0
      ))
    ) {
      return yield* stale;
    }
    return {
      ...task,
      comments: listed.comments,
      ...(next === undefined ? {} : { progress: next }),
    };
  }).pipe(Effect.withSpan("ChatSurfaces.updateTodoProgress"));
