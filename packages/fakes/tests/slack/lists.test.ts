import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run } from "./support";

const TITLES = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];

const seed = Effect.flatMap(SlackFake, (fake) =>
  fake.surfaces.addList({
    title: "Todo",
    user: "U0ALICE",
    schema: [
      { id: "Col0", key: "name", type: "text", is_primary_column: true },
      { id: "Col1", key: "todo_completed", type: "todo_completed" },
      { id: "Col2", key: "todo_assignee", type: "todo_assignee" },
      { id: "Col3", key: "todo_due_date", type: "todo_due_date" },
      { id: "Col4", key: "Col4", type: "message" },
    ],
    items: TITLES.map((text, index) => ({
      fields: { Col0: { text } },
      ...(index === 1
        ? {
            comments: [
              { user: "U0ALICE", text: "first" },
              { user: "U0BOB", text: "second" },
            ],
          }
        : {}),
    })),
  })
);

interface View {
  readonly columns: { id: string; position: string; visible: boolean }[];
  readonly default_view_key?: string;
  readonly filters?: unknown[];
  readonly name: string;
  readonly sorts?: unknown[];
  readonly type: string;
}

describe("SlackFake lists", () => {
  test("files.info carries Slack's views and default view", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const info = yield* call(
          "files.info",
          { file: list.id },
          yield* aliceToken
        );
        const meta = info.body.file.list_metadata;
        const views: View[] = meta.views;
        expect(meta.default_view).toBe("");
        expect(views.map((view) => [view.type, view.name])).toEqual([
          ["record", "Record"],
          ["table", "All items"],
          ["table", "Incomplete items"],
          ["table", "Completed items"],
          ["table", "Assigned to me"],
        ]);
        const custom = views.at(-1);
        const byPosition = [...(custom?.columns ?? [])].sort(
          (left, right) => Number(left.position) - Number(right.position)
        );
        expect(byPosition.map((column) => [column.id, column.visible])).toEqual(
          [
            ["Col0", true],
            ["Col4", false],
            ["Col3", true],
            ["Col2", true],
            ["Col1", true],
          ]
        );
        expect([custom?.filters, custom?.sorts]).toEqual([
          [
            {
              key: "todo_assignee",
              operator: "contains",
              values: ["viewer"],
              column_id: "Col2",
            },
          ],
          [{ key: "todo_due_date", ascending: true, column_id: "Col3" }],
        ]);
      })
    ));

  test("items come back out of position order, like Slack", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const items = yield* call(
          "slackLists.items.list",
          { list_id: list.id },
          yield* aliceToken
        );
        const listed: { id: string; position: string }[] = items.body.items;
        const rank = (id: string) => list.itemIds.indexOf(id);
        expect(listed.map((item) => rank(item.id))).toEqual([
          2, 5, 1, 0, 4, 3, 6,
        ]);
        expect(
          listed.map((item) => Number(item.position) - rank(item.id))
        ).toEqual(new Array(7).fill(Number(listed[3]?.position)));
      })
    ));

  test("the list's comment channel holds roots that match their threads", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const token = yield* aliceToken;
        const channel = `C${list.id.slice(1)}`;
        const history = yield* call(
          "conversations.history",
          { channel },
          token
        );
        expect(history.body.messages).toEqual([
          expect.objectContaining({
            subtype: "list_record_comment",
            reply_count: 2,
            slack_list: { list_id: list.id, list_record_id: list.itemIds[1] },
          }),
        ]);
        const replies = yield* call(
          "conversations.replies",
          { channel, ts: `${list.id}-${list.itemIds[1]}` },
          token
        );
        expect(
          replies.body.messages.map((message: { text: string }) => message.text)
        ).toEqual(["A comment was added", "first", "second"]);
      })
    ));

  test("a message cell takes a pasted link", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const url =
          "https://acme.slack.com/archives/C0GENERAL/p1793000000000100";
        yield* call(
          "slackLists.items.update",
          {
            list_id: list.id,
            cells: JSON.stringify([
              { row_id: list.itemIds[0], column_id: "Col4", message: [url] },
            ]),
          },
          yield* aliceToken
        );
        const fake = yield* SlackFake;
        const item = yield* fake.surfaces.listItem(
          list.id,
          list.itemIds[0] ?? ""
        );
        expect(item?.fields.get("Col4")).toEqual({
          message: [url],
          value: [url],
        });
      })
    ));

  test("a created item lands last with its initial fields", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const created = yield* call(
          "slackLists.items.create",
          {
            list_id: list.id,
            initial_fields: JSON.stringify([
              { column_id: "Col1", checkbox: false },
            ]),
          },
          yield* aliceToken
        );
        const { item } = created.body;
        const fake = yield* SlackFake;
        const stored = yield* fake.surfaces.listItem(list.id, item.id);
        expect(stored?.fields.get("Col1")).toEqual({
          checkbox: false,
          value: false,
        });
        const listed = yield* call(
          "slackLists.items.list",
          { list_id: list.id },
          yield* aliceToken
        );
        const positions = listed.body.items.map((entry: { position: string }) =>
          Number(entry.position)
        );
        expect(Number(item.position)).toBe(Math.max(...positions));
        expect(positions.length).toBe(list.itemIds.length + 1);
      })
    ));

  test("views written with lists.views.* read back through files.info", () =>
    run(
      Effect.gen(function* () {
        const list = yield* seed;
        const token = yield* aliceToken;
        const viewsOf = () =>
          call("files.info", { file: list.id }, token).pipe(
            Effect.map(
              (info): (View & { id: string })[] =>
                info.body.file.list_metadata.views
            )
          );
        const created = yield* call(
          "lists.views.create",
          {
            list_id: list.id,
            type: "table",
            name: "Due soon",
            filters: JSON.stringify([
              { column_id: "Col3", operator: "is_not_empty", values: [] },
            ]),
            sorts: JSON.stringify([{ column_id: "Col3", ascending: true }]),
          },
          token
        );
        const id: string = created.body.id;
        const updated = yield* call(
          "lists.views.update",
          {
            list_id: list.id,
            id,
            sorts: "[]",
            grouping: JSON.stringify({ group_by_column_id: "Col2" }),
            columns: JSON.stringify([{ id: "Col4", visible: false }]),
          },
          token
        );
        expect(updated.body.ok).toBe(true);
        const view = (yield* viewsOf()).find((entry) => entry.id === id);
        expect(view).toMatchObject({
          name: "Due soon",
          type: "table",
          sorts: [],
          grouping: { group_by_column_id: "Col2" },
          filters: [
            expect.objectContaining({
              column_id: "Col3",
              operator: "is_not_empty",
            }),
          ],
        });
        expect(
          view?.columns.find((column) => column.id === "Col4")?.visible
        ).toBe(false);
        const refused = yield* call(
          "lists.views.update",
          {
            list_id: list.id,
            id,
            filters: JSON.stringify([
              { column_id: "Col3", operator: "between", values: [] },
            ]),
          },
          token
        );
        expect(refused.body.error).toBe("invalid_filter_operator");
      })
    ));
});
