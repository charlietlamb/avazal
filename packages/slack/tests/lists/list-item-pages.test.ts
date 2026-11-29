import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../../src/provider/reads/slack-surfaces";

const list = ExternalId.make("F0BIG");
const ROWS = 2500;
const rows = Array.from({ length: ROWS }, (_, index) => ({
  id: `Rec${index}`,
  fields: [],
}));

const readAll = (pageCap: number) => {
  const pages: unknown[] = [];
  const call: SurfaceDeps["call"] = (method, params, schema) => {
    const start = Number(params.cursor ?? 0);
    const end = start + Math.min(Number(params.limit), pageCap);
    const open = params.archived !== true;
    if (method === "slackLists.items.list" && open) {
      pages.push(params.limit);
    }
    const response = {
      "files.info": {
        file: {
          id: list,
          filetype: "list",
          list_metadata: { schema: [{ id: "Col0", type: "text" }] },
        },
      },
      "slackLists.items.list": {
        items: open ? rows.slice(start, end) : [],
        response_metadata: {
          next_cursor: open && end < ROWS ? String(end) : "",
        },
      },
      "conversations.history": { messages: [], has_more: false },
    }[method as "files.info"];
    return Effect.map(
      Schema.decodeUnknown(schema)(response).pipe(Effect.orDie),
      (result) => ({ result, self: ExternalId.make("U1") })
    );
  };
  return makeSurfaces({
    call,
    download: () => Effect.succeed(""),
    listed: true,
  })
    .tasks(list)
    .pipe(
      Effect.map((content) => ({ pages, tasks: content.tasks.length })),
      Effect.runPromise
    );
};

describe("Slack list item pages", () => {
  test("a list past a thousand rows reads whole in one call", async () => {
    expect(await readAll(Number.POSITIVE_INFINITY)).toEqual({
      pages: [5000],
      tasks: ROWS,
    });
  });

  test("follows cursors when Slack returns smaller pages", async () => {
    const { pages, tasks } = await readAll(100);
    expect(tasks).toBe(ROWS);
    expect(pages).toHaveLength(25);
  });
});
