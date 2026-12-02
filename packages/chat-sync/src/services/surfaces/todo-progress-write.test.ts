import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { progressValue } from "@avazal/schema/tasks/todo-progress";
import { Effect, Either } from "effect";
import { updateTodoProgress } from "./todo-progress-write";

const itemId = ExternalId.make("Rec1");
const done: TaskField = {
  id: "Col1",
  name: "Completed",
  type: { _tag: "Checkbox" },
  role: "done",
  editable: true,
  system: true,
  origin: "source",
  sync: null,
};
const fields = [done];
const task: Task = {
  id: itemId,
  updatedAt: new Date("2025-01-01T00:00:00Z"),
  values: { Col1: { _tag: "Checkbox", checked: false } },
  createdAt: null,
  createdBy: null,
  comments: null,
  position: null,
  viewPositions: {},
};
const list = Effect.succeed({
  title: "Todo",
  fields,
  tasks: [task],
  views: [],
  defaultView: null,
  capabilities: { create: true, comments: "none" as const },
});

test("rejects when a human edits Slack after the progress snapshot, without saving", async () => {
  let writes = 0;
  const outcome = await Effect.runPromise(
    Effect.either(
      updateTodoProgress({
        itemId,
        list,
        expectedRevision: undefined,
        value: progressValue("blocked"),
        fetch: Effect.succeed({
          fields,
          task: {
            ...task,
            updatedAt: new Date("2025-01-01T00:00:01Z"),
          },
        }),
        write: () =>
          Effect.sync(() => {
            writes += 1;
            return true;
          }),
      })
    )
  );
  expect(Either.isLeft(outcome)).toBe(true);
  expect(writes).toBe(0);
});

test("saves an open Todo using the observed local version", async () => {
  const saved = await Effect.runPromise(
    updateTodoProgress({
      itemId,
      list: Effect.map(list, (content) => ({
        ...content,
        tasks: [{ ...task, progressVersion: 3 }],
      })),
      expectedRevision: undefined,
      value: progressValue("blocked"),
      fetch: Effect.succeed({ fields, task }),
      write: (sourceAt, progress, version) =>
        Effect.sync(() => {
          expect(sourceAt.toISOString()).toBe("2025-01-01T00:00:00.000Z");
          expect(progress).toBe("blocked");
          expect(version).toBe(3);
          return true;
        }),
    })
  );
  expect(saved.progress).toBe("blocked");
  expect(saved.values).toEqual(task.values);
});

test("does not restore an old progress receipt when its local version was invalidated", async () => {
  const outcome = await Effect.runPromise(
    Effect.either(
      updateTodoProgress({
        itemId,
        list,
        expectedRevision: { sourceAt: "2025-01-01T00:00:00.000Z", version: 1 },
        value: progressValue("in_progress"),
        fetch: Effect.succeed({ fields, task }),
        write: (_, __, version) => Effect.succeed(version === 2),
      })
    )
  );
  expect(Either.isLeft(outcome)).toBe(true);
});
