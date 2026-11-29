import { describe, expect, test } from "bun:test";
import type { ChatWriteError } from "@avazal/chat/domain/errors";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import {
  makeListReads,
  newListSchemas,
} from "../../src/provider/reads/slack-list-reads";
import type { SessionCall } from "../../src/transport/wire";

const PAGE = 100;
const OPEN_ITEMS = 1100;
const list = ExternalId.make("F0LARGE");

const listFile = {
  file: {
    id: "F0LARGE",
    filetype: "list",
    list_metadata: { schema: [{ id: "Col1", key: "name", type: "text" }] },
  },
};

const page = (cursor: string | undefined, total: number) => {
  const start = Number(cursor ?? 0);
  const end = Math.min(start + PAGE, total);
  return {
    items: Array.from({ length: end - start }, (_, index) => ({
      id: `Rec${start + index}`,
      fields: [],
    })),
    response_metadata: { next_cursor: end < total ? String(end) : "" },
  };
};

const call: SessionCall<ChatWriteError> = (method, params) =>
  Effect.succeed({
    result: (method === "files.info"
      ? listFile
      : page(
          params.cursor as string | undefined,
          params.archived === true ? 0 : OPEN_ITEMS
        )) as never,
    self: ExternalId.make("U0SELF"),
  });

describe("red team BD-014: a large Slack list loads every item", () => {
  test.failing("a list with 1,100 open items returns all 1,100", async () => {
    const { items } = await Effect.runPromise(
      makeListReads(call, newListSchemas()).listContent(list)
    );
    expect(items.open.length).toBe(OPEN_ITEMS);
  });
});
