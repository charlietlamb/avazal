import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { FieldSync, TaskField } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { fieldWrites } from "@/tasks/api/field-writes";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_conversation"),
  fileId: ExternalId.make("F0LIST"),
  workspaceId: ChatWorkspaceId.make("chws_team"),
};

const NOTES: TaskField = {
  id: TaskFieldId.make("avz:notes"),
  name: "Notes",
  type: { _tag: "Text" },
  role: null,
  editable: true,
  system: false,
  origin: "avazal",
  sync: null,
  visibility: { byDefault: true, views: {} },
  manageable: true,
};

const SLACK_NOTES: TaskField = {
  ...NOTES,
  id: TaskFieldId.make("Col01"),
  origin: "source",
  visibility: undefined,
};

const syncing = (sync: FieldSync | null): TaskField => ({ ...NOTES, sync });

const refused = () => Promise.reject(new Error("Slack said invalid_arguments"));

const backend = (
  overrides: Partial<Parameters<typeof fieldWrites>[0]> = {}
) => {
  const calls: string[] = [];
  const log =
    <A extends unknown[], R>(name: string, result: (...args: A) => R) =>
    (...args: A) => {
      calls.push(`${name} ${JSON.stringify(args.at(-1))}`);
      return result(...args);
    };
  const api = {
    createField: log("createField", () => Promise.resolve(NOTES)),
    createSlackColumn: log("createSlackColumn", () =>
      Promise.resolve({ id: "Col01", key: "col01" })
    ),
    deleteField: log("deleteField", () => Promise.resolve()),
    deleteSlackColumn: log("deleteSlackColumn", () => Promise.resolve()),
    renameSlackColumn: log("renameSlackColumn", () => Promise.resolve()),
    setFieldViews: log("setFieldViews", () => Promise.resolve(NOTES)),
    syncFieldToSlack: log("syncFieldToSlack", () =>
      Promise.resolve(SLACK_NOTES)
    ),
    updateField: log("updateField", () => Promise.resolve(SLACK_NOTES)),
    ...overrides,
  };
  return { calls, writes: fieldWrites(api, KEY) };
};

const NEW_NOTES = {
  name: "Notes",
  kind: "text",
  multi: false,
  options: [],
  showIn: "all",
} as const;

const EVENTS = { column: () => undefined, progress: () => undefined };

describe("field writes", () => {
  test("a field synced at creation adds the Slack column first, then links it", async () => {
    const { calls, writes } = backend();
    expect(
      await writes.create({ field: NEW_NOTES, slackView: "View0ALL" })
    ).toEqual(SLACK_NOTES);
    expect(calls).toEqual([
      'createSlackColumn {"workspaceId":"chws_team","fileId":"F0LIST","viewId":"View0ALL","name":"Notes","type":"text"}',
      `createField ${JSON.stringify(NEW_NOTES)}`,
      'syncFieldToSlack "Col01"',
    ]);
  });

  test("a refused Slack column leaves nothing in Avazal", async () => {
    const { calls, writes } = backend({ createSlackColumn: refused });
    await expect(
      writes.create({ field: NEW_NOTES, slackView: "View0ALL" })
    ).rejects.toThrow("invalid_arguments");
    expect(calls).toEqual([]);
  });

  test("a failed link takes the new column and field back out", async () => {
    const { calls, writes } = backend({ syncFieldToSlack: refused });
    await expect(
      writes.create({ field: NEW_NOTES, slackView: "View0ALL" })
    ).rejects.toThrow();
    expect(calls.slice(-2).toSorted()).toEqual([
      'deleteField "avz:notes"',
      'deleteSlackColumn {"workspaceId":"chws_team","fileId":"F0LIST","columnId":"Col01"}',
    ]);
  });

  test("renaming a Slack field renames the column before Avazal", async () => {
    const { calls, writes } = backend();
    await writes.save({
      field: SLACK_NOTES,
      patch: { name: "Context" },
      views: [],
    });
    expect(calls).toEqual([
      'renameSlackColumn {"workspaceId":"chws_team","fileId":"F0LIST","columnId":"Col01","name":"Context"}',
      'updateField {"name":"Context"}',
    ]);
  });

  test("a refused rename never reaches Avazal", async () => {
    const { calls, writes } = backend({ renameSlackColumn: refused });
    await expect(
      writes.save({ field: SLACK_NOTES, patch: { name: "Context" }, views: [] })
    ).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  test("deleting a Slack field deletes the column, and a refusal keeps the field", async () => {
    const ok = backend();
    await ok.writes.remove(SLACK_NOTES);
    expect(ok.calls).toEqual([
      'deleteSlackColumn {"workspaceId":"chws_team","fileId":"F0LIST","columnId":"Col01"}',
      'deleteField "Col01"',
    ]);
    const no = backend({ deleteSlackColumn: refused });
    await expect(no.writes.remove(SLACK_NOTES)).rejects.toThrow();
    expect(no.calls).toEqual([]);
    const avazal = backend();
    await avazal.writes.remove(NOTES);
    expect(avazal.calls).toEqual(['deleteField "avz:notes"']);
  });

  test("converting copies in chunks until the field reads as the Slack column", async () => {
    const steps = [
      syncing({ state: "copying", done: 2, total: 5 }),
      syncing({ state: "copying", done: 4, total: 5 }),
      SLACK_NOTES,
    ];
    const { calls, writes } = backend({
      syncFieldToSlack: () => Promise.resolve(steps.shift() ?? SLACK_NOTES),
    });
    const seen: number[] = [];
    const columns: string[] = [];
    expect(
      await writes.sync(NOTES, "View0ALL", {
        column: (id) => columns.push(id),
        progress: (field) => seen.push(field.sync?.done ?? -1),
      })
    ).toEqual(SLACK_NOTES);
    expect(seen).toEqual([2, 4]);
    expect(columns).toEqual(["Col01"]);
    expect(calls).toHaveLength(1);
  });

  test("a resumed or retried convert never adds a second column", async () => {
    const resumed = backend();
    await resumed.writes.sync(
      syncing({ state: "partial", done: 4, total: 5 }),
      "View0ALL",
      EVENTS
    );
    const retried = backend();
    await retried.writes.sync(NOTES, "View0ALL", EVENTS, "Col01");
    expect([...resumed.calls, ...retried.calls]).toEqual([
      "syncFieldToSlack undefined",
      'syncFieldToSlack "Col01"',
    ]);
  });

  test("a partial copy stops and hands back what was copied", async () => {
    const partial = syncing({ state: "partial", done: 4, total: 5 });
    const { writes } = backend({
      syncFieldToSlack: () => Promise.resolve(partial),
    });
    expect(await writes.sync(NOTES, "View0ALL", EVENTS)).toEqual(partial);
  });
});
