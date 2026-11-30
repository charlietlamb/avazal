import { describe, expect, test } from "bun:test";
import { Duration, Effect, TestClock } from "effect";
import { makeFakeServer, makeFakeSlack, type PostOutcome } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const request = {
  _tag: "SendMessage",
  workspaceId: "chws_1",
  conversationId: "C1",
  content: {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "MemberMention", memberId: "U0AUTUMN" as never },
          { _tag: "Text", text: " ping" },
        ],
      },
    ],
  },
  threadRootId: null,
  broadcast: false,
  clientMessageId: "pending-1",
} satisfies SlackRequestInput;

const setup = (
  options: {
    readonly memberId?: string;
    readonly postOutcomes?: readonly PostOutcome[];
    readonly signedOut?: boolean;
  } = {}
) => {
  const slack = makeFakeSlack({
    channels: [],
    signedOut: options.signedOut ?? false,
    ...(options.memberId === undefined ? {} : { memberId: options.memberId }),
    ...(options.postOutcomes === undefined
      ? {}
      : { postOutcomes: options.postOutcomes }),
  });
  const server = makeFakeServer({ channels: [] });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: server.layer,
  });
  const send = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const sendAll = (inputs: readonly SlackRequestInput[]) =>
    runWithTestClock(Effect.forEach(inputs, askBridge), layer);
  const posted = () =>
    slack.calls.filter((call) => call.method === "chat.postMessage");
  return { slack, server, layer, send, sendAll, posted };
};

describe("SlackBridge SendMessage", () => {
  test("posts through the person's session with the shared payload, keyed by the outbox id", async () => {
    const { send, posted } = setup();
    expect(await send(request)).toEqual({
      _tag: "Done",
      value: {
        messageId: "1800000900.000100",
        message: {
          type: "message",
          ts: "1800000900.000100",
          user: "U1",
        },
      },
    });
    expect(posted().map((call) => call.params)).toEqual([
      {
        token: "xoxc-1",
        channel: "C1",
        text: "<@U0AUTUMN> ping",
        blocks: JSON.stringify([
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [
                  { type: "user", user_id: "U0AUTUMN" },
                  { type: "text", text: " ping" },
                ],
              },
            ],
          },
        ]),
        client_msg_id: "pending-1",
      },
    ]);
  });

  test("later sends go straight to Slack without rechecking the connection or identity", async () => {
    const { slack, server, sendAll, posted } = setup();
    const outcomes = await sendAll([
      request,
      { ...request, clientMessageId: "pending-2" },
      { ...request, clientMessageId: "pending-3" },
    ]);
    expect(outcomes.map((outcome) => outcome._tag)).toEqual([
      "Done",
      "Done",
      "Done",
    ]);
    expect(slack.calls.map((call) => call.method)).toEqual([
      "auth.test",
      "chat.postMessage",
      "chat.postMessage",
      "chat.postMessage",
    ]);
    expect(posted().length).toBe(3);
    expect(server.connectionReads()).toBe(1);
  });

  test("connections are re-read in the background, so a send after a quiet spell doesn't wait for them", async () => {
    const { server, slack, layer } = setup();
    const readsBeforeLaterSend = await runWithTestClock(
      Effect.gen(function* () {
        yield* askBridge(request);
        yield* TestClock.adjust(Duration.minutes(6));
        const reads = server.connectionReads();
        const later = yield* askBridge({
          ...request,
          clientMessageId: "pending-2",
        });
        return { reads, later: later._tag };
      }),
      layer
    );
    expect(readsBeforeLaterSend).toEqual({ reads: 2, later: "Done" });
    expect(server.connectionReads()).toBe(2);
    expect(slack.calls.map((call) => call.method)).toEqual([
      "auth.test",
      "chat.postMessage",
      "chat.postMessage",
    ]);
  });

  test("a workspace missing from the cached connections is looked up again before refusing", async () => {
    const { server, sendAll } = setup();
    const outcomes = await sendAll([
      { ...request, workspaceId: "chws_other" },
      request,
    ]);
    expect(outcomes.map((outcome) => outcome._tag)).toEqual([
      "NotDone",
      "Done",
    ]);
    expect(server.connectionReads()).toBe(2);
  });

  test("a thread reply carries its root and broadcast flag", async () => {
    const { send, posted } = setup();
    await send({
      ...request,
      threadRootId: "1700000000.000100",
      broadcast: true,
    });
    expect(posted()[0]?.params).toMatchObject({
      thread_ts: "1700000000.000100",
      reply_broadcast: "true",
    });
  });

  test("a response lost after Slack posted is retried with the same id and posts once", async () => {
    const { slack, send, posted } = setup({
      postOutcomes: ["response_lost", "posted"],
    });
    expect(await send(request)).toEqual({
      _tag: "Done",
      value: {
        messageId: "1800000900.000100",
        message: {
          type: "message",
          ts: "1800000900.000100",
          user: "U1",
        },
      },
    });
    expect(posted().length).toBe(2);
    expect(slack.posts.length).toBe(1);
  });

  test("a response that never comes back is unknown, never a reason to post another way", async () => {
    const { slack, send } = setup({
      postOutcomes: Array.from({ length: 10 }, () => "response_lost" as const),
    });
    expect((await send(request))._tag).toBe("Unknown");
    expect(slack.posts.length).toBe(1);
  });

  test("Slack refusing the post means nothing was sent", async () => {
    const { slack, send } = setup({ postOutcomes: ["refused"] });
    expect(await send(request)).toEqual({
      _tag: "NotDone",
      reason: "not_in_channel",
      method: "chat.postMessage",
    });
    expect(slack.posts.length).toBe(0);
  });

  test("without a Slack session nothing is posted", async () => {
    const { send, posted } = setup({ signedOut: true });
    expect((await send(request))._tag).toBe("NotDone");
    expect(posted()).toEqual([]);
  });

  test("a session signed in as someone else never posts", async () => {
    const { send, posted } = setup({ memberId: "U0SOMEONE_ELSE" });
    expect(await send(request)).toEqual({
      _tag: "NotDone",
      reason: "signed in to Slack as someone else",
    });
    expect(posted()).toEqual([]);
  });

  test("a workspace this device isn't connected to never posts", async () => {
    const { send, posted } = setup();
    expect((await send({ ...request, workspaceId: "chws_other" }))._tag).toBe(
      "NotDone"
    );
    expect(posted()).toEqual([]);
  });
});
