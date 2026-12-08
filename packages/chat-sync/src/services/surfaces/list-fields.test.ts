import { expect, test } from "bun:test";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { Effect } from "effect";
import { listFields } from "./list-fields";

const FILE = "F1" as ExternalId;

const field = (id: string): TaskField => ({
  id: TaskFieldId.make(id),
  name: id,
  type: { _tag: "Text" },
  role: null,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

const content = (fields: readonly TaskField[]) =>
  ({ fields, tasks: [] }) as unknown as TaskContent;

test("reads only the columns when the provider has taskFields", async () => {
  const reads: string[] = [];
  const fields = await Effect.runPromise(
    listFields(
      {
        taskFields: (fileId) =>
          Effect.sync(() => {
            reads.push(`fields:${fileId}`);
            return [field("done")];
          }),
        tasks: (fileId) =>
          Effect.sync(() => {
            reads.push(`tasks:${fileId}`);
            return content([]);
          }),
      },
      FILE
    )
  );

  expect(fields.map((each) => each.id)).toEqual([TaskFieldId.make("done")]);
  expect(reads).toEqual(["fields:F1"]);
});

test("falls back to the list read when the provider lacks taskFields", async () => {
  const reads: string[] = [];
  const fields = await Effect.runPromise(
    listFields(
      {
        tasks: (fileId) =>
          Effect.sync(() => {
            reads.push(`tasks:${fileId}`);
            return content([field("title"), field("done")]);
          }),
      },
      FILE
    )
  );

  expect(fields.map((each) => each.id)).toEqual([
    TaskFieldId.make("title"),
    TaskFieldId.make("done"),
  ]);
  expect(reads).toEqual(["tasks:F1"]);
});
