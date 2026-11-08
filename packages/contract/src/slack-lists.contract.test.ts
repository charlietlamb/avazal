import { expect, test } from "bun:test";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { ListItems, SurfaceFileInfo } from "@avazal/slack/schemas/surfaces";
import { Effect } from "effect";
import { compare, report } from "./compare";
import {
  itemProblems,
  itemsWithPositions,
  SLACK_POSITIONS_NOTE,
  viewProblems,
} from "./slack-lists";

const token = process.env.SLACK_LISTS_TOKEN;
const fileId = process.env.SLACK_LISTS_FILE;
const SLACK_API = "https://slack.com/api";

const post = async (
  api: string,
  bearer: string,
  method: string,
  params: Record<string, string>
) => {
  const response = await fetch(`${api}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}` },
    body: new URLSearchParams(params),
  });
  const body = (await response.json()) as { ok: boolean; error?: string };
  if (!body.ok) {
    throw new Error(`${method} failed: ${body.error}`);
  }
  return body;
};

const fakeSide = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const bearer = yield* fake.grantToken("U0ALICE");
  const list = yield* fake.surfaces.addList({
    title: "Todo",
    user: "U0ALICE",
    schema: [
      { id: "Col0", key: "name", type: "text", is_primary_column: true },
      { id: "Col1", key: "todo_completed", type: "todo_completed" },
    ],
    items: [{ fields: { Col0: { text: "One" } } }],
  });
  return yield* Effect.promise(async () => ({
    info: await post(fake.apiUrl, bearer, "files.info", { file: list.id }),
    items: await post(fake.apiUrl, bearer, "slackLists.items.list", {
      list_id: list.id,
      limit: "100",
    }),
  }));
}).pipe(Effect.provide(SlackFakeLive), Effect.scoped);

test.skipIf(!(token && fileId))(
  "real Slack list views decode and items carry no positions",
  async () => {
    const bearer = token ?? "";
    const file = fileId ?? "";
    const info = await post(SLACK_API, bearer, "files.info", { file });
    const items = await post(SLACK_API, bearer, "slackLists.items.list", {
      list_id: file,
      limit: "100",
    });
    const fake = await Effect.runPromise(fakeSide);
    const drifts = [
      compare("slack files.info (list)", SurfaceFileInfo, info, fake.info),
      compare("slack slackLists.items.list", ListItems, items, fake.items),
    ];
    report(drifts);
    expect([...viewProblems(info), ...itemProblems(items)]).toEqual([]);
    expect({
      note: SLACK_POSITIONS_NOTE,
      items: itemsWithPositions(items),
    }).toEqual({ note: SLACK_POSITIONS_NOTE, items: [] });
  }
);
