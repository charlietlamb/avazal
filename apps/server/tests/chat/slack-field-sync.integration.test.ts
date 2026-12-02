import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { todoField, todoFieldValue } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json, SLACK } from "./chat-write-harness";

const ROWS = 12;
const NOTES = { id: "Col9", key: "Col9", name: "Notes", type: "text" };

const text = (value: string) => ({
  _tag: "Text",
  rich: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
  },
});

const listWith = (slug: string, owner?: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const connected = yield* connectWithChannel(slug);
    const list = yield* fake.surfaces.addList({
      title: "Launch",
      user: owner ?? SLACK.bob,
      schema: [
        { id: "Col0", name: "Item", type: "text", is_primary_column: true },
        { id: "Col1", name: "Remarks", type: "text" },
      ],
      items: Array.from({ length: ROWS }, (_, index) => ({
        fields: { Col0: { text: `Row ${index}` } },
      })),
    });
    const path = `/v1/chat/conversations/${connected.conversationId}/lists/${list.id}`;
    return { ...connected, fake, list, path };
  });

it.live(ChatApiHarness, 180_000)("Slack field sync", (it) => {
  it.effect(
    "a text field converts to Slack in resumable chunks, then reads as the Slack column",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, fake, list, path } = yield* listWith("slack-convert");
        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Notes", kind: "text" })
        );
        const fieldId: string = created.body.id;
        const uuid = fieldId.slice("avz:".length);
        yield* Effect.forEach(list.itemIds, (itemId, index) =>
          call(
            `${path}/items/${itemId}`,
            json("PATCH", { fieldId, value: text(`Note ${index}`) })
          )
        );
        const sync = `${path}/fields/${fieldId}/slack`;
        expect(yield* call(sync, json("POST", { columnId: NOTES.id }))).toEqual(
          { status: 404, body: { _tag: "SlackColumnNotFound" } }
        );

        yield* fake.surfaces.addListColumn(list.id, NOTES);
        const first = yield* call(sync, json("POST", { columnId: NOTES.id }));
        expect([first.status, first.body.origin, first.body.sync]).toEqual([
          200,
          "avazal",
          { state: "copying", done: 10, total: ROWS },
        ]);
        const copying = yield* call(path, json("GET"));
        const ids = copying.body.fields.map(
          (field: { id: string }) => field.id
        );
        expect(ids).toContain(fieldId);
        expect(ids).not.toContain(NOTES.id);
        expect(
          copying.body.tasks.every(
            (task: { values: Record<string, unknown> }) =>
              task.values[fieldId] !== undefined
          )
        ).toBe(true);

        yield* fake.refuseNext("slackLists.items.update", "internal_error");
        const partial = yield* call(sync, json("POST", {}));
        expect(partial.body.sync).toEqual({
          state: "partial",
          done: 11,
          total: ROWS,
        });

        const done = yield* call(sync, json("POST", {}));
        expect(done.body).toMatchObject({
          id: NOTES.id,
          origin: "source",
          sync: null,
          manageable: true,
        });
        const read = yield* call(path, json("GET"));
        const fields = read.body.fields.map(
          (field: { id: string }) => field.id
        );
        expect(fields).toContain(NOTES.id);
        expect(fields).not.toContain(fieldId);
        expect(
          (yield* fake.surfaces.listItem(
            list.id,
            list.itemIds[3] ?? ""
          ))?.fields.get(NOTES.id)?.text
        ).toBe("Note 3");
        const [rows, values] = yield* Effect.promise(() =>
          Promise.all([
            db.select().from(todoField).where(eq(todoField.id, uuid)),
            db
              .select()
              .from(todoFieldValue)
              .where(eq(todoFieldValue.fieldId, uuid)),
          ])
        );
        expect(rows.map((row) => [row.slackColumnId, row.sync])).toEqual([
          [NOTES.id, null],
        ]);
        expect(values).toEqual([]);
        expect(yield* call(sync, json("POST", {}))).toMatchObject({
          status: 200,
          body: { id: NOTES.id, origin: "source" },
        });

        const renamed = yield* call(
          `${path}/fields/${NOTES.id}`,
          json("PATCH", { name: "Context" })
        );
        expect([renamed.status, renamed.body.name]).toEqual([200, "Context"]);
        expect(
          yield* call(
            `${path}/fields/${NOTES.id}`,
            json("PATCH", { type: { _tag: "Number" } })
          )
        ).toEqual({
          status: 409,
          body: { _tag: "SlackSyncUnavailable", reason: "type_unproven" },
        });
        expect(
          yield* call(`${path}/fields/Col7`, json("PATCH", { name: "Gone" }))
        ).toEqual({ status: 404, body: { _tag: "SlackColumnNotFound" } });

        expect(
          (yield* call(`${path}/fields/Col1`, json("DELETE"))).status
        ).toBe(403);
        yield* fake.surfaces.removeListColumn(list.id, NOTES.id);
        expect(
          (yield* call(`${path}/fields/${NOTES.id}`, json("DELETE"))).status
        ).toBe(204);
        expect(
          yield* Effect.promise(() =>
            db.select().from(todoField).where(eq(todoField.id, uuid))
          )
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect("only text fields sync, and only to a text column", () =>
    Effect.gen(function* () {
      const { call, path } = yield* listWith("slack-refuse");
      const number = yield* call(
        `${path}/fields`,
        json("POST", { name: "Points", kind: "number" })
      );
      expect(
        yield* call(
          `${path}/fields/${number.body.id}/slack`,
          json("POST", { columnId: "Col1" })
        )
      ).toEqual({
        status: 409,
        body: { _tag: "SlackSyncUnavailable", reason: "type_unproven" },
      });
      const notes = yield* call(
        `${path}/fields`,
        json("POST", { name: "Notes", kind: "text" })
      );
      expect(
        yield* call(
          `${path}/fields/${notes.body.id}/slack`,
          json("POST", { columnId: "Col0" })
        )
      ).toEqual({ status: 404, body: { _tag: "SlackColumnNotFound" } });
    }).pipe(Effect.scoped)
  );

  it.effect("the Slack list's creator manages every Slack text field", () =>
    Effect.gen(function* () {
      const { call, fake, list, path } = yield* listWith(
        "slack-owner",
        "U0SLACKOWNER"
      );
      const read = yield* call(path, json("GET"));
      expect(
        read.body.fields.map((field: { id: string; manageable?: boolean }) => [
          field.id,
          field.manageable,
        ])
      ).toEqual([
        ["Col0", undefined],
        ["Col1", true],
      ]);
      yield* fake.surfaces.removeListColumn(list.id, "Col1");
      expect((yield* call(`${path}/fields/Col1`, json("DELETE"))).status).toBe(
        204
      );
    }).pipe(Effect.scoped)
  );
});
