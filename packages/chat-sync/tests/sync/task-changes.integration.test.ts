import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatEvent, chatTaskRow, chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { ExternalId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { asc, eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;

const SCHEMA = [
  { id: "Col0", key: "name", type: "text", is_primary_column: true },
  { id: "Col1", key: "todo_completed", type: "todo_completed" },
  { id: "Col2", key: "todo_assignee", type: "todo_assignee" },
];

const taskEvents = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ payload: chatEvent.payload })
        .from(chatEvent)
        .where(eq(chatEvent.workspaceId, workspaceId))
        .orderBy(asc(chatEvent.seq))
    );
    return rows
      .map((row) => row.payload as { readonly _tag: string })
      .filter((payload) => payload._tag === "task.changed");
  });

const callLists = (method: string, params: Record<string, string>) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* fake.grantToken(alice, ["lists:write"]);
    yield* Effect.promise(() =>
      fetch(`${fake.apiUrl}/${method}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: new URLSearchParams(params),
      })
    );
  });

const updateCell = (
  listId: string,
  rowId: string,
  cell: Record<string, unknown>
) =>
  callLists("slackLists.items.update", {
    list_id: listId,
    cells: JSON.stringify([{ row_id: rowId, ...cell }]),
  });

it.live(harness(true), 60_000)("todo change detection", (it) => {
  it.effect(
    "seeds silently, then emits one event per change and none when nothing changed",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("task_changes", alice);
        yield* drainJobs();
        const db = yield* Database;
        const [workspace] = yield* Effect.promise(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, organizationId))
        );
        const workspaceId = toWorkspaceId(workspace?.id);
        const fake = yield* SlackFake;
        const list = yield* fake.surfaces.addList({
          title: "Launch",
          user: alice,
          schema: SCHEMA,
          items: [{ fields: { Col0: { text: "Ship it" } } }],
        });
        const [rowId = ""] = list.itemIds;
        const ingest = yield* ChatIngest;
        const fetchFile = ingest.followUps(workspaceId, [
          {
            _tag: "FetchFile",
            fileId: ExternalId.make(list.id),
            editorId: ExternalId.make(alice),
          },
        ]);

        yield* fetchFile;
        const seeded = yield* Effect.promise(() =>
          db
            .select()
            .from(chatTaskRow)
            .where(eq(chatTaskRow.workspaceId, workspaceId))
        );
        expect(seeded.map((row) => row.itemId)).toEqual([rowId]);
        expect(yield* taskEvents(workspaceId)).toEqual([]);

        yield* updateCell(list.id, rowId, { column_id: "Col2", user: [bob] });
        yield* fetchFile;
        const assigned = {
          _tag: "task.changed",
          fileId: list.id,
          itemId: rowId,
          change: "assigned",
          actorId: alice,
          assigneeIds: [bob],
          creatorId: alice,
        };
        expect(yield* taskEvents(workspaceId)).toEqual([assigned]);

        yield* fetchFile;
        expect(yield* taskEvents(workspaceId)).toEqual([assigned]);

        yield* updateCell(list.id, rowId, {
          column_id: "Col1",
          checkbox: true,
        });
        yield* fetchFile;
        expect(yield* taskEvents(workspaceId)).toEqual([
          assigned,
          { ...assigned, change: "completed" },
        ]);
      })
  );

  it.effect(
    "a change to one item of a large list rewrites only that row, and removed items go",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("task_rows_diff", alice);
        yield* drainJobs();
        const db = yield* Database;
        const [workspace] = yield* Effect.promise(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, organizationId))
        );
        const workspaceId = toWorkspaceId(workspace?.id);
        const fake = yield* SlackFake;
        const list = yield* fake.surfaces.addList({
          title: "Backlog",
          user: alice,
          schema: SCHEMA,
          items: Array.from({ length: 1500 }, (_, index) => ({
            fields: { Col0: { text: `Item ${index}` } },
          })),
        });
        const [changed = "", removed = ""] = list.itemIds;
        const fetchFile = (yield* ChatIngest).followUps(workspaceId, [
          { _tag: "FetchFile", fileId: ExternalId.make(list.id) },
        ]);
        const versions = Effect.promise(() =>
          db.execute<{ item_id: string; version: string }>(
            sql`select item_id, xmin::text as version from chat_task_rows where workspace_id = ${workspaceId}`
          )
        ).pipe(
          Effect.map(
            (result) =>
              new Map(result.rows.map((row) => [row.item_id, row.version]))
          )
        );

        yield* fetchFile;
        const seeded = yield* versions;
        expect(seeded.size).toBe(1500);

        yield* updateCell(list.id, changed, {
          column_id: "Col1",
          checkbox: true,
        });
        yield* callLists("slackLists.items.delete", {
          list_id: list.id,
          id: removed,
        });
        yield* fetchFile;
        const after = yield* versions;
        expect(after.size).toBe(1499);
        expect(after.has(removed)).toBe(false);
        const rewritten = [...after].filter(
          ([itemId, version]) => seeded.get(itemId) !== version
        );
        expect(rewritten.map(([itemId]) => itemId)).toEqual([changed]);
        const [done] = yield* Effect.promise(() =>
          db
            .select({ done: chatTaskRow.done })
            .from(chatTaskRow)
            .where(eq(chatTaskRow.itemId, changed))
        );
        expect(done?.done).toBe(true);
      })
  );
});
