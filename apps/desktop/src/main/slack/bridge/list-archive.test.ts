import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const archive = {
  _tag: "SetListItemArchived",
  workspaceId: "chws_1",
  fileId: "F0LIST",
  itemId: "Rec0ONE",
  archived: true,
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
  const ask = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const calls = () => slack.calls.filter((call) => call.method !== "auth.test");
  return { ask, calls };
};

describe("SlackBridge SetListItemArchived", () => {
  test("archives the row the way Slack's client does and confirms it reads back archived", async () => {
    const { ask, calls } = setup();
    expect((await ask(archive))._tag).toBe("Done");
    const [write, read] = calls();
    expect(write?.method).toBe("lists.records.archive");
    expect(write?.params).toEqual({
      token: "xoxc-1",
      list_id: "F0LIST",
      ids: "Rec0ONE",
    });
    expect(read?.method).toBe("slackLists.items.list");
    expect(read?.params).toMatchObject({ list_id: "F0LIST", archived: "true" });
  });

  test("restores an archived row through the same method, as Slack's client does", async () => {
    const { ask, calls } = setup();
    await ask(archive);
    expect((await ask({ ...archive, archived: false }))._tag).toBe("Done");
    expect(calls().at(-2)).toMatchObject({
      method: "lists.records.archive",
      params: { list_id: "F0LIST", ids: "Rec0ONE", restore: "true" },
    });
  });

  test("names the Slack method that refused", async () => {
    expect(await setup().ask({ ...archive, fileId: "" })).toEqual({
      _tag: "NotDone",
      reason: "invalid_arguments",
      method: "lists.records.archive",
    });
  });

  test("says why when there's no session", async () => {
    expect((await setup({ signedOut: true }).ask(archive))._tag).not.toBe(
      "Done"
    );
  });
});
