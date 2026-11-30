import { describe, expect, test } from "bun:test";
import { VIEWER } from "@avazal/schema/tasks/tasks";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const write = {
  _tag: "WriteListView",
  workspaceId: "chws_1",
  fileId: "F0LIST",
  target: { _tag: "Update", viewId: "View0MINE" },
  columns: [
    { fieldId: "Col0", visible: true },
    { fieldId: "Col2", visible: true },
  ],
  filters: [{ fieldId: "Col2", op: { _tag: "Is", values: [VIEWER] } }],
  sorts: [{ fieldId: "Col3", direction: "asc" }],
  groupBy: null,
  hidden: ["Col2"],
} satisfies SlackRequestInput;

const setup = (options: { readonly signedOut?: boolean } = {}) => {
  const slack = makeFakeSlack({
    channels: [],
    signedOut: options.signedOut ?? false,
  });
  const server = makeFakeServer({ channels: [] });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: server.layer,
  });
  const save = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const sent = () =>
    slack.calls.filter((call) => call.method.startsWith("lists.views."));
  return { save, sent };
};

describe("SlackBridge WriteListView", () => {
  test("updates a view with Slack's own filter, sort, grouping and column shapes", async () => {
    const { save, sent } = setup();
    expect(await save(write)).toEqual({ _tag: "Done", value: "View0MINE" });
    const [call] = sent();
    expect(call?.method).toBe("lists.views.update");
    expect(call?.params).toMatchObject({ list_id: "F0LIST", id: "View0MINE" });
    expect(JSON.parse(call?.params.filters ?? "")).toEqual([
      { column_id: "Col2", operator: "contains", values: ["viewer"] },
    ]);
    expect(JSON.parse(call?.params.sorts ?? "")).toEqual([
      { column_id: "Col3", ascending: true },
    ]);
    expect(JSON.parse(call?.params.columns ?? "")).toEqual([
      { id: "Col0", visible: true },
      { id: "Col2", visible: false },
    ]);
  });

  test("creates a named table view and hands back its id", async () => {
    const { save, sent } = setup();
    const outcome = await save({
      ...write,
      target: { _tag: "Create", name: "Mine by due date" },
    });
    expect(outcome).toEqual({ _tag: "Done", value: "View0NEW" });
    expect(sent()[0]?.params).toMatchObject({
      list_id: "F0LIST",
      type: "table",
      name: "Mine by due date",
    });
  });

  test("says why when Slack refuses or there's no session", async () => {
    expect(
      await setup().save({
        ...write,
        target: { _tag: "Update", viewId: "nope" },
      })
    ).toEqual({
      _tag: "NotDone",
      reason: "invalid_view",
      method: "lists.views.update",
    });
    const signedOut = setup({ signedOut: true });
    expect(await signedOut.save(write)).toEqual({
      _tag: "NotDone",
      reason: "no Slack session",
    });
    expect(signedOut.sent()).toEqual([]);
  });
});
