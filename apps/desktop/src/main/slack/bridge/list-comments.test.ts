import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack, ts } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const request = {
  _tag: "ReadListComments",
  workspaceId: "chws_1",
  fileId: "F0LIST",
  itemId: "Rec1",
} satisfies SlackRequestInput;

const setup = (
  options: {
    readonly signedOut?: boolean;
    readonly replies?: readonly string[];
  } = {}
) => {
  const slack = makeFakeSlack({
    channels: [
      {
        id: "C0LIST",
        messages: [],
        threads: { "F0LIST-Rec1": options.replies ?? [ts(2), ts(3)] },
      },
    ],
    signedOut: options.signedOut ?? false,
  });
  const server = makeFakeServer({ channels: [] });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: server.layer,
  });
  const read = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const asked = () =>
    slack.calls
      .filter((call) => call.method === "conversations.replies")
      .map((call) => ({ channel: call.params.channel, ts: call.params.ts }));
  return { asked, read };
};

describe("SlackListComments", () => {
  test("reads the record's thread from the list's comment channel through the session", async () => {
    const { asked, read } = setup();
    const outcome = await read(request);
    expect(outcome).toMatchObject({
      _tag: "Done",
      value: { hasMore: false, nextCursor: null },
    });
    expect(
      outcome._tag === "Done"
        ? (outcome.value as { messages: unknown[] }).messages.length
        : 0
    ).toBe(3);
    expect(asked()).toEqual([{ channel: "C0LIST", ts: "F0LIST-Rec1" }]);
  });

  test("says why when this device has no Slack session", async () => {
    const { asked, read } = setup({ signedOut: true });
    expect(await read(request)).toEqual({
      _tag: "NotDone",
      reason: "no Slack session",
    });
    expect(asked()).toEqual([]);
  });

  test("starts with the newest records and uses the oldest visible reply as the next boundary", async () => {
    const replies = Array.from({ length: 202 }, (_, i) => ts(i + 2));
    const { read } = setup({ replies });
    const newest = await read(request);
    expect(newest).toMatchObject({
      _tag: "Done",
      value: {
        hasMore: true,
        nextCursor: ts(5),
        messages: [
          expect.objectContaining({ ts: "F0LIST-Rec1" }),
          ...replies.slice(3).map((id) => expect.objectContaining({ ts: id })),
        ],
      },
    });
    expect(await read({ ...request, cursor: ts(5) })).toMatchObject({
      _tag: "Done",
      value: {
        hasMore: false,
        nextCursor: null,
        messages: [
          expect.objectContaining({ ts: "F0LIST-Rec1" }),
          ...replies
            .slice(0, 3)
            .map((id) => expect.objectContaining({ ts: id })),
        ],
      },
    });
  });

  test("a workspace this device isn't connected to isn't read", async () => {
    const { read } = setup();
    expect(await read({ ...request, workspaceId: "chws_other" })).toEqual({
      _tag: "NotDone",
      reason: "no Slack connection on this device",
    });
  });
});
