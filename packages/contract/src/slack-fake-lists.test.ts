import { describe, expect, test } from "bun:test";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { Effect } from "effect";
import { itemProblems, itemsWithPositions, viewProblems } from "./slack-lists";

const post = async (
  api: string,
  token: string,
  method: string,
  params: Record<string, string>
) => {
  const response = await fetch(`${api}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: new URLSearchParams(params),
  });
  return (await response.json()) as unknown;
};

const fakeList = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const token = yield* fake.grantToken("U0ALICE");
  const list = yield* fake.surfaces.addList({
    title: "Todo",
    user: "U0ALICE",
    schema: [
      { id: "Col0", key: "name", type: "text", is_primary_column: true },
      { id: "Col1", key: "todo_completed", type: "todo_completed" },
      { id: "Col2", key: "todo_assignee", type: "todo_assignee" },
    ],
    items: [{ fields: { Col0: { text: "One" } } }, { fields: {} }],
  });
  return yield* Effect.promise(async () => ({
    info: await post(fake.apiUrl, token, "files.info", { file: list.id }),
    items: await post(fake.apiUrl, token, "slackLists.items.list", {
      list_id: list.id,
    }),
  }));
}).pipe(Effect.provide(SlackFakeLive), Effect.scoped);

describe("Slack fake lists", () => {
  test("decode views and items with the Slack client's own schemas", async () => {
    const { info, items } = await Effect.runPromise(fakeList);
    expect([...viewProblems(info), ...itemProblems(items)]).toEqual([]);
    expect(itemsWithPositions(items)).toHaveLength(2);
  });
});
