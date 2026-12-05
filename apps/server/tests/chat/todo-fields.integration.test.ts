import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  todoActivity,
  todoField,
  todoFieldValue,
  todoViewField,
  workItemAgentClaim,
} from "@avazal/db/schema";
import { pgErrorCode } from "@avazal/db-client/pg-error";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { toExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { workItemsStore } from "../../src/routes/work-items-store";
import { signUpAsOwner } from "../worker/worker-harness";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json, SLACK } from "./chat-write-harness";

const ROW = {
  id: toExternalId("row-1"),
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
};

const workItemIn = (organizationId: string) =>
  Effect.gen(function* () {
    const [task] = yield* workItemsStore(yield* Database).attach(
      {
        organizationId,
        sourceProvider: "slack",
        sourceWorkspaceId: "T1",
        sourceListId: "F1",
      },
      [ROW]
    );
    if (task?.work === undefined) {
      return yield* Effect.dieMessage("Missing work item");
    }
    return task.work.id;
  });

const fieldIn = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = new Date(yield* Clock.currentTimeMillis);
    const id = crypto.randomUUID();
    yield* Effect.promise(() =>
      db.insert(todoField).values({
        id,
        organizationId,
        sourceProvider: "slack",
        sourceWorkspaceId: "T1",
        sourceListId: "F1",
        definition: new Uint8Array([1]),
        agent: false,
        defaultVisible: true,
        createdByUserId: "user",
        createdAt: now,
        updatedAt: now,
      })
    );
    return id;
  });

it.live(ChatApiHarness, 180_000)("todo fields", (it) => {
  it.effect(
    "a field is created, takes a value, reads back with the list and its delete cascades",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const { call, conversationId } =
          yield* connectWithChannel("todo-fields");
        const list = yield* fake.surfaces.addList({
          title: "Launch",
          user: SLACK.bob,
          schema: [
            { id: "Col0", name: "Item", type: "text", is_primary_column: true },
            { id: "Col1", name: "Due", type: "date" },
          ],
          items: [{ fields: { Col0: { text: "Rate card" } } }],
        });
        const [itemId] = list.itemIds;
        const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
        const item = `${path}/items/${itemId}`;
        const before = yield* call(path, json("GET"));
        const [shown, hidden] = before.body.views;

        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Estimate", kind: "number", showIn: [shown.id] })
        );
        expect(created.status).toBe(201);
        expect(created.body).toMatchObject({
          name: "Estimate",
          type: { _tag: "Number" },
          role: null,
          origin: "avazal",
          sync: null,
        });
        const fieldId: string = created.body.id;
        expect(fieldId).toStartWith("avz:");
        const agent = yield* call(
          `${path}/fields`,
          json("POST", { name: "Agent", kind: "agent" })
        );
        expect(agent.status).toBe(201);
        expect(
          yield* call(
            `${path}/fields`,
            json("POST", { name: "Second agent", kind: "agent" })
          )
        ).toEqual({ status: 409, body: { _tag: "AgentFieldExists" } });
        expect(
          yield* call(
            `${path}/fields`,
            json("POST", { name: "due", kind: "text" })
          )
        ).toEqual({
          status: 409,
          body: { _tag: "FieldNameTaken", name: "due" },
        });

        const written = yield* call(
          item,
          json("PATCH", { fieldId, value: { _tag: "Number", value: 3 } })
        );
        expect([written.status, written.body.values[fieldId]]).toEqual([
          200,
          { _tag: "Number", value: 3 },
        ]);
        expect(
          yield* call(
            item,
            json("PATCH", {
              fieldId,
              value: { _tag: "Checkbox", checked: true },
            })
          )
        ).toEqual({
          status: 422,
          body: {
            _tag: "ChatRejected",
            reason: "Estimate can't hold that value",
          },
        });
        expect(
          yield* call(
            item,
            json("PATCH", { fieldId: agent.body.id, value: { _tag: "Empty" } })
          )
        ).toEqual({ status: 400, body: { _tag: "FieldReadOnly" } });

        const read = yield* call(path, json("GET"));
        expect(
          read.body.fields.map((field: { name: string }) => field.name)
        ).toEqual(["Item", "Due", "Estimate", "Agent"]);
        expect(read.body.tasks[0].values[fieldId]).toEqual({
          _tag: "Number",
          value: 3,
        });
        const columnIn = (viewId: string) =>
          read.body.views
            .find((view: { id: string }) => view.id === viewId)
            .columns.find(
              (column: { fieldId: string }) => column.fieldId === fieldId
            );
        expect([columnIn(shown.id), columnIn(hidden.id)]).toEqual([
          { fieldId, visible: true },
          { fieldId, visible: false },
        ]);

        const field = `${path}/fields/${fieldId}`;
        expect(
          yield* call(field, json("PATCH", { type: { _tag: "Text" } }))
        ).toEqual({ status: 409, body: { _tag: "FieldTypeLocked" } });
        const renamed = yield* call(field, json("PATCH", { name: "Points" }));
        expect([renamed.status, renamed.body.name]).toEqual([200, "Points"]);
        const views = yield* call(
          `${field}/views`,
          json("PUT", { views: [{ viewId: hidden.id, visible: true }] })
        );
        expect(views.status).toBe(200);
        const reread = yield* call(path, json("GET"));
        expect(
          reread.body.views
            .find((view: { id: string }) => view.id === hidden.id)
            .columns.find(
              (column: { fieldId: string }) => column.fieldId === fieldId
            )
        ).toEqual({ fieldId, visible: true });

        const uuid = fieldId.slice("avz:".length);
        expect((yield* call(field, json("DELETE"))).status).toBe(204);
        expect(
          (yield* call(path, json("GET"))).body.fields.map(
            (entry: { id: string }) => entry.id
          )
        ).not.toContain(fieldId);
        expect(
          yield* Effect.promise(() =>
            Promise.all([
              db
                .select()
                .from(todoFieldValue)
                .where(eq(todoFieldValue.fieldId, uuid)),
              db
                .select()
                .from(todoViewField)
                .where(eq(todoViewField.fieldId, uuid)),
            ])
          )
        ).toEqual([[], []]);
        expect((yield* call(field, json("DELETE"))).status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "activity records each Avazal field change once, newest first, and goes with its field",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const { call, conversationId } =
          yield* connectWithChannel("todo-activity");
        const list = yield* fake.surfaces.addList({
          title: "Launch",
          user: SLACK.bob,
          schema: [
            { id: "Col0", name: "Item", type: "text", is_primary_column: true },
          ],
          items: [{ fields: { Col0: { text: "Rate card" } } }],
        });
        const [itemId] = list.itemIds;
        const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
        const item = `${path}/items/${itemId}`;
        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Estimate", kind: "number" })
        );
        const fieldId: string = created.body.id;
        const set = (value: unknown) =>
          call(item, json("PATCH", { fieldId, value }));

        expect((yield* call(`${item}/activity`, json("GET"))).body).toEqual({
          entries: [],
          nextCursor: null,
        });
        yield* set({ _tag: "Number", value: 3 });
        yield* set({ _tag: "Number", value: 3 });
        yield* set({ _tag: "Number", value: 5 });
        yield* set({ _tag: "Checkbox", checked: true });
        yield* set({ _tag: "Empty" });

        const activity = yield* call(`${item}/activity`, json("GET"));
        expect(activity.status).toBe(200);
        expect(
          activity.body.entries.map(
            (entry: { fieldId: string; before: unknown; after: unknown }) => [
              entry.fieldId,
              entry.before,
              entry.after,
            ]
          )
        ).toEqual([
          [fieldId, { _tag: "Number", value: 5 }, { _tag: "Empty" }],
          [fieldId, { _tag: "Number", value: 3 }, { _tag: "Number", value: 5 }],
          [fieldId, { _tag: "Empty" }, { _tag: "Number", value: 3 }],
        ]);
        expect(activity.body.entries[0].actor).toMatchObject({
          name: expect.any(String),
        });
        expect(activity.body.nextCursor).toBeNull();

        const [newest] = activity.body.entries;
        const older = yield* call(
          `${item}/activity?cursor=${newest.id}`,
          json("GET")
        );
        expect(
          older.body.entries.map((entry: { id: string }) => entry.id)
        ).toEqual(
          activity.body.entries
            .slice(1)
            .map((entry: { id: string }) => entry.id)
        );
        expect(
          (yield* call(`${item}/activity?cursor=nope`, json("GET"))).status
        ).toBe(400);
        expect(
          (yield* call(`${path}/items/Rec404/activity`, json("GET"))).status
        ).toBe(404);

        expect(
          (yield* call(`${path}/fields/${fieldId}`, json("DELETE"))).status
        ).toBe(204);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(todoActivity)
              .where(eq(todoActivity.fieldId, fieldId.slice("avz:".length)))
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect("values never join a field or item from another organization", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner: a } = yield* signUpAsOwner("fields-tenant-a");
      const { owner: b } = yield* signUpAsOwner("fields-tenant-b");
      const fieldId = yield* fieldIn(a.organizationId);
      const otherItem = yield* workItemIn(b.organizationId);
      const now = new Date(yield* Clock.currentTimeMillis);
      const insert = (organizationId: string) =>
        Effect.flip(
          Effect.tryPromise(() =>
            db.insert(todoFieldValue).values({
              fieldId,
              workItemId: otherItem,
              organizationId,
              value: new Uint8Array([1]),
              updatedByUserId: a.userId,
              updatedAt: now,
            })
          )
        ).pipe(Effect.map((error) => pgErrorCode(error.cause)));
      expect([
        yield* insert(a.organizationId),
        yield* insert(b.organizationId),
      ]).toEqual(["23503", "23503"]);
    })
  );

  it.effect("a claim outlives the run it points at", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner } = yield* signUpAsOwner("fields-claim");
      const workItemId = yield* workItemIn(owner.organizationId);
      const now = new Date(yield* Clock.currentTimeMillis);
      const runId = `run_${crypto.randomUUID()}`;
      yield* Effect.promise(() =>
        db.insert(agentRun).values({
          id: runId,
          organizationId: owner.organizationId,
          requesterUserId: owner.userId,
          access: "credits",
          harness: "fake",
          title: new Uint8Array([1]),
          state: "working",
          source: new Uint8Array([1]),
          bound: false,
          createdAt: now,
          updatedAt: now,
        })
      );
      const [claim] = yield* Effect.promise(() =>
        db
          .insert(workItemAgentClaim)
          .values({
            workItemId,
            organizationId: owner.organizationId,
            agent: {
              _tag: "Harness",
              connectionId: AgentConnectionId.make("acred_fake"),
            },
            runId,
            linkedFrom: "run",
            links: [],
            createdAt: now,
          })
          .returning({ id: workItemAgentClaim.id })
      );
      yield* Effect.promise(() =>
        db.delete(agentRun).where(eq(agentRun.id, runId))
      );
      expect(
        yield* Effect.promise(() =>
          db
            .select({
              runId: workItemAgentClaim.runId,
              organizationId: workItemAgentClaim.organizationId,
            })
            .from(workItemAgentClaim)
            .where(eq(workItemAgentClaim.id, claim?.id ?? ""))
        )
      ).toEqual([{ runId: null, organizationId: owner.organizationId }]);
    })
  );
});
