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
    expect(write?.params).toMatchObject({
      list_id: "F0LIST",
      id: "Rec0ONE",
      record_ids: '["Rec0ONE"]',
    });
    expect(read?.method).toBe("slackLists.items.list");
    expect(read?.params).toMatchObject({ list_id: "F0LIST", archived: "true" });
  });

  test("restores an archived row", async () => {
    const { ask, calls } = setup();
    await ask(archive);
    expect((await ask({ ...archive, archived: false }))._tag).toBe("Done");
    expect(calls().map((call) => call.method)).toContain(
      "lists.records.restore"
    );
  });

  test("says why when there's no session", async () => {
    expect((await setup({ signedOut: true }).ask(archive))._tag).not.toBe(
      "Done"
    );
  });
});
