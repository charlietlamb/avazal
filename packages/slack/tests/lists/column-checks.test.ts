import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Transient } from "@avazal/schema/providers/errors";
import { Effect, Schema } from "effect";
import { makeColumnChecks } from "../../src/provider/writes/slack-column-checks";
import {
  type SessionCall,
  SlackApiError,
  type WireError,
} from "../../src/transport/wire";

const list = ExternalId.make("F0CD6C1JAF4");
const ROW = "Rec0ROW1";
const VIEW = "View0ALL";

const READS: Record<string, unknown> = {
  "slackLists.items.list": { items: [{ id: ROW }] },
  "files.info": {
    file: {
      list_metadata: { schema: [], views: [{ id: VIEW, type: "table" }] },
    },
  },
};

const setup = (
  reads: Record<string, unknown>,
  failures: Record<string, WireError> = {}
) => {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const call: SessionCall<WireError> = (method, params, schema) =>
    Effect.suspend(() => {
      calls.push({ method, params });
      const failure = failures[method];
      return failure === undefined
        ? Effect.map(
            Schema.decodeUnknown(schema)(reads[method] ?? {}).pipe(
              Effect.orDie
            ),
            (result) => ({ result, self: ExternalId.make("U1") })
          )
        : Effect.fail(failure);
    });
  const checks = makeColumnChecks(call).slackColumnChecks;
  return { calls, run: () => Effect.runPromise(checks(list)) };
};

test("records each OAuth check with the Slack error code and argument names only", async () => {
  const { calls, run } = setup(READS, {
    "slackLists.items.update": new SlackApiError({
      method: "slackLists.items.update",
      error: "column_id_not_provided",
    }),
    "lists.columns.create": new SlackApiError({
      method: "lists.columns.create",
      error: "not_allowed_token_type",
    }),
  });
  expect(await run()).toEqual([
    {
      check: 4,
      method: "slackLists.items.update",
      args: ["list_id", "cells"],
      ok: false,
      error: "column_id_not_provided",
    },
    {
      check: 6,
      method: "lists.columns.create",
      args: ["list_id", "view_id", "name", "type", "options"],
      ok: false,
      error: "not_allowed_token_type",
    },
  ]);
  expect(calls.map(({ method }) => method)).toEqual([
    "slackLists.items.list",
    "slackLists.items.update",
    "files.info",
    "lists.columns.create",
  ]);
});

test("check 4 sends a text cell for a column to create on the first row; check 6 creates a text column in the first view", async () => {
  const { calls, run } = setup(READS);
  const results = await run();
  expect(results.map(({ check, ok, error }) => ({ check, ok, error }))).toEqual(
    [
      { check: 4, ok: true, error: null },
      { check: 6, ok: true, error: null },
    ]
  );
  const [, update, , create] = calls;
  expect(JSON.parse(String(update?.params.cells))).toEqual([
    {
      row_id: ROW,
      column_id_to_create: "Col0AVAZCHK1",
      rich_text: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "Avazal check" }],
            },
          ],
        },
      ],
    },
  ]);
  expect(create?.params).toMatchObject({
    list_id: list,
    view_id: VIEW,
    name: "Avazal check oauth",
    type: "text",
  });
});

test("a failed setup read is recorded against its own method; other wire failures use the error tag", async () => {
  const { calls, run } = setup(
    { ...READS, "slackLists.items.list": { items: [] } },
    { "files.info": new Transient({ reason: "slack files.info 500" }) }
  );
  expect(await run()).toEqual([
    {
      check: 4,
      method: "slackLists.items.list",
      args: ["list_id", "limit"],
      ok: false,
      error: "no_rows",
    },
    {
      check: 6,
      method: "files.info",
      args: ["file"],
      ok: false,
      error: "Transient",
    },
  ]);
  expect(calls.map(({ method }) => method)).toEqual([
    "slackLists.items.list",
    "files.info",
  ]);
});
