import { describe, expect, test } from "bun:test";
import type { SlackSendRequest } from "@avazal/schema/desktop/slack-send";
import {
  Duration,
  Effect,
  Layer,
  Logger,
  LogLevel,
  TestClock,
  TestContext,
} from "effect";
import { makeFakeServer, makeFakeSlack, type PostOutcome } from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import { SlackSend, SlackSendLive } from "./slack-send";

const request: SlackSendRequest = {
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
};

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
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  const layer = SlackSendLive.pipe(
    Layer.provide(web),
    Layer.provide(server.layer)
  );
  const send = (input: SlackSendRequest) =>
    Effect.runPromise(
      Effect.flatMap(SlackSend, (sender) =>
        Effect.fork(sender.send(input)).pipe(
          Effect.tap(() => TestClock.adjust(Duration.minutes(1))),
          Effect.flatMap((fiber) => fiber.await),
          Effect.flatten
        )
      ).pipe(
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
        Logger.withMinimumLogLevel(LogLevel.Error)
      )
    );
  const posted = () =>
    slack.calls.filter((call) => call.method === "chat.postMessage");
  return { slack, send, posted };
};

describe("SlackSend", () => {
  test("posts through the person's session with the shared payload, keyed by the outbox id", async () => {
    const { send, posted } = setup();
    expect(await send(request)).toEqual({
      _tag: "Sent",
      messageId: "1800000900.000100",
      message: {
        type: "message",
        ts: "1800000900.000100",
        user: "U1",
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
      _tag: "Sent",
      messageId: "1800000900.000100",
      message: {
        type: "message",
        ts: "1800000900.000100",
        user: "U1",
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
      _tag: "NotSent",
      reason: "not_in_channel",
    });
    expect(slack.posts.length).toBe(0);
  });

  test("without a Slack session nothing is posted", async () => {
    const { send, posted } = setup({ signedOut: true });
    expect((await send(request))._tag).toBe("NotSent");
    expect(posted()).toEqual([]);
  });

  test("a session signed in as someone else never posts", async () => {
    const { send, posted } = setup({ memberId: "U0SOMEONE_ELSE" });
    expect(await send(request)).toEqual({
      _tag: "NotSent",
      reason: "signed in to Slack as someone else",
    });
    expect(posted()).toEqual([]);
  });

  test("a workspace this device isn't connected to never posts", async () => {
    const { send, posted } = setup();
    expect((await send({ ...request, workspaceId: "chws_other" }))._tag).toBe(
      "NotSent"
    );
    expect(posted()).toEqual([]);
  });
});
