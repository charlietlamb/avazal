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
const OPEN_ITEMS = 2050;
const ARCHIVED_ITEMS = 120;
const list = ExternalId.make("F0PAGED");

const listFile = {
  file: {
    id: "F0PAGED",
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
          params.archived === true ? ARCHIVED_ITEMS : OPEN_ITEMS
        )) as never,
    self: ExternalId.make("U0SELF"),
  });

describe("list item pages", () => {
  test("a list past 1,000 items reads every open and archived page", async () => {
    const { items } = await Effect.runPromise(
      makeListReads(call, newListSchemas()).listContent(list)
    );
    expect(items.open.length).toBe(OPEN_ITEMS);
    expect(items.open.at(-1)?.id).toBe(`Rec${OPEN_ITEMS - 1}`);
    expect(items.archived.length).toBe(ARCHIVED_ITEMS);
  });
});
