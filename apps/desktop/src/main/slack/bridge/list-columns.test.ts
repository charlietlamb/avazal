import { describe, expect, test } from "bun:test";
import { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import { Either, Schema } from "effect";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const decodeRequest = Schema.decodeUnknownEither(SlackRequest);

const target = { workspaceId: "chws_1", fileId: "F0LIST" };

const create = {
  _tag: "CreateListColumn",
  ...target,
  viewId: "View0ALL",
  name: "Notes",
  type: "text",
} satisfies SlackRequestInput;

const setup = (maxColumns?: number) => {
  const slack = makeFakeSlack({
    channels: [],
    lists: [
      {
        id: "F0LIST",
        views: ["View0ALL"],
        ...(maxColumns === undefined ? {} : { maxColumns }),
      },
    ],
  });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: makeFakeServer({ channels: [] }).layer,
  });
  const ask = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const sent = (method: string) =>
    slack.calls.filter((call) => call.method === method);
  return { ask, sent, columns: () => slack.listColumns("F0LIST") };
};

describe("SlackBridge list columns", () => {
  test("creates a text column the way Slack's client does and hands back its id and key", async () => {
    const { ask, sent } = setup();
    expect(await ask(create)).toEqual({
      _tag: "Done",
      value: { id: "Col01", key: "col01" },
    });
    expect(sent("lists.columns.create")[0]?.params).toEqual({
      token: "xoxc-1",
      list_id: "F0LIST",
      view_id: "View0ALL",
      name: "Notes",
      type: "text",
      options: '{"format":"text"}',
    });
  });

  test("takes the last column with the name when two share it", async () => {
    const { ask } = setup();
    await ask(create);
    expect(await ask(create)).toEqual({
      _tag: "Done",
      value: { id: "Col02", key: "col02" },
    });
  });

  test("refuses types Slack hasn't been proven to accept", () => {
    expect(Either.isLeft(decodeRequest({ ...create, type: "select" }))).toBe(
      true
    );
  });

  test("names Slack's refusal when the view is missing or the list is full", async () => {
    expect(await setup().ask({ ...create, viewId: "" })).toEqual({
      _tag: "NotDone",
      reason: "invalid_arguments",
      method: "lists.columns.create",
    });
    expect(await setup(0).ask(create)).toEqual({
      _tag: "NotDone",
      reason: "over_column_maximum",
      method: "lists.columns.create",
    });
  });

  test("renames by column id, resolving its key, sending the stored options back, and confirms the new name", async () => {
    const { ask, sent, columns } = setup();
    await ask(create);
    expect(
      await ask({
        _tag: "RenameListColumn",
        ...target,
        columnId: "Col01",
        name: "Probe notes",
      })
    ).toEqual({ _tag: "Done" });
    expect(sent("lists.columns.update")[0]?.params).toEqual({
      token: "xoxc-1",
      list_id: "F0LIST",
      key: "col01",
      name: "Probe notes",
      options: '{"format":"text"}',
      backfill_missing_cells_with_default: "true",
    });
    expect(columns().map((column) => column.name)).toEqual(["Probe notes"]);
  });

  test("won't rename a column that isn't there", async () => {
    const { ask, sent } = setup();
    expect(
      await ask({
        _tag: "RenameListColumn",
        ...target,
        columnId: "Col09",
        name: "Gone",
      })
    ).toEqual({
      _tag: "NotDone",
      reason: "column_not_found",
      method: "lists.columns.update",
    });
    expect(sent("lists.columns.update")).toEqual([]);
  });

  test("deletes by column id, and an already deleted column counts as deleted", async () => {
    const { ask, sent, columns } = setup();
    await ask(create);
    const remove = {
      _tag: "DeleteListColumn",
      ...target,
      columnId: "Col01",
    } satisfies SlackRequestInput;
    expect(await ask(remove)).toEqual({ _tag: "Done" });
    expect(sent("lists.columns.delete")[0]?.params).toEqual({
      token: "xoxc-1",
      list_id: "F0LIST",
      key: "col01",
    });
    expect(columns()).toEqual([]);
    expect(await ask(remove)).toEqual({ _tag: "Done" });
  });

  test("says why when there's no list to read back", async () => {
    expect(
      await setup().ask({
        _tag: "DeleteListColumn",
        ...target,
        fileId: "F0OTHER",
        columnId: "Col01",
      })
    ).toEqual({
      _tag: "NotDone",
      reason: "file_not_found",
      method: "files.info",
    });
  });
});
