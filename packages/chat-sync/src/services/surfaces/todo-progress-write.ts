import { Rejected } from "@avazal/chat/domain/errors";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { type FieldValue, type TodoProgress, taskDone } from "@avazal/schema/tasks/tasks";
import { checkboxOnly, progressOf } from "@avazal/schema/tasks/todo-progress";
import { Clock, Effect } from "effect";
import type { ConversationWriter, WriteError } from "../writes/write-context";

const SLACK_REVISION_SETTLE_MS = 1000;
const stale = new Rejected({
  reason: "This Todo changed; read it again before setting progress",
});

interface ProgressWrite {
  readonly writer: ConversationWriter;
  readonly fileId: ExternalId;
  readonly itemId: ExternalId;
  readonly value: FieldValue;
  readonly expectedRevision: string | undefined;
  readonly list: Effect.Effect<TaskContent, WriteError>;
  readonly write: (revision: Date, progress: TodoProgress | undefined) => Effect.Effect<boolean>;
}

const settled = (at: Date) =>
  Effect.map(Clock.currentTimeMillis, (now) => at.getTime() + SLACK_REVISION_SETTLE_MS <= now);

export const updateTodoProgress = ({
  writer, fileId, itemId, value, expectedRevision, list, write,
}: ProgressWrite) =>
  Effect.gen(function* () {
    const next = progressOf(value);
    if (value._tag !== "Empty" && next === undefined) {
      return yield* new Rejected({ reason: "Choose In progress, Blocked, or Open" });
    }
    const { tasks, fields } = yield* list;
    const listed = tasks.find((task) => task.id === itemId);
    if (!listed?.updatedAt || listed.archived || !checkboxOnly(fields)) {
      return yield* new Rejected({ reason: "Avazal progress requires an active checkbox-only Todo with a Slack revision" });
    }
    const revision = listed.updatedAt;
    if (expectedRevision !== undefined && expectedRevision !== revision.toISOString()) {
      return yield* stale;
    }
    if (!(yield* settled(revision))) {
      yield* Effect.sleep(SLACK_REVISION_SETTLE_MS);
    }
    const current = yield* writer.run((chat) =>
      chat.taskForProgress?.(fileId, itemId) ??
      Effect.fail(new Rejected({ reason: "Slack did not confirm edit access to this item" }))
    );
    const task = current.task;
    if (!checkboxOnly(current.fields) || taskDone(current.fields, task) !== false) {
      return yield* new Rejected({ reason: "Avazal progress requires an open checkbox-only Todo" });
    }
    if (task.updatedAt?.getTime() !== revision.getTime() || !(yield* settled(revision))) {
      return yield* stale;
    }
    if (!(yield* write(revision, next))) {
      return yield* stale;
    }
    return { ...task, comments: listed.comments, ...(next === undefined ? {} : { progress: next }) };
  }).pipe(Effect.withSpan("ChatSurfaces.updateTodoProgress"));
