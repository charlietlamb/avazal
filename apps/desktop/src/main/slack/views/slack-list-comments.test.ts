import { describe, expect, test } from "bun:test";
import type { SlackListCommentsRequest } from "@avazal/schema/desktop/slack-list-comments";
import {
  Duration,
  Effect,
  Layer,
  Logger,
  LogLevel,
  TestClock,
  TestContext,
} from "effect";
import { makeFakeServer, makeFakeSlack, ts } from "../slack-fake";
import { slackPacerLayer } from "../transport/pacer";
import { SlackWebLive } from "../transport/web-api";
import {
  SlackListComments,
  SlackListCommentsLive,
} from "./slack-list-comments";

const request: SlackListCommentsRequest = {
  workspaceId: "chws_1",
  fileId: "F0LIST",
  itemId: "Rec1",
};

const setup = (options: { readonly signedOut?: boolean } = {}) => {
  const slack = makeFakeSlack({
    channels: [
      {
        id: "C0LIST",
        messages: [],
        threads: { "F0LIST-Rec1": [ts(2), ts(3)] },
      },
    ],
    signedOut: options.signedOut ?? false,
  });
  const server = makeFakeServer({ channels: [] });
  const web = SlackWebLive.pipe(
    Layer.provide(slack.transport),
    Layer.provide(
      slackPacerLayer({ interval: Duration.zero, jitter: Duration.zero })
    )
  );
  const layer = SlackListCommentsLive.pipe(
    Layer.provide(web),
    Layer.provide(server.layer)
  );
  const read = (input: SlackListCommentsRequest) =>
    Effect.runPromise(
      Effect.flatMap(SlackListComments, (comments) =>
        Effect.fork(comments.read(input)).pipe(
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
    expect(outcome._tag).toBe("Read");
    expect(outcome._tag === "Read" ? outcome.messages.length : 0).toBe(3);
    expect(asked()).toEqual([{ channel: "C0LIST", ts: "F0LIST-Rec1" }]);
  });

  test("says why when this device has no Slack session", async () => {
    const { asked, read } = setup({ signedOut: true });
    expect(await read(request)).toEqual({
      _tag: "NotRead",
      reason: "no Slack session",
    });
    expect(asked()).toEqual([]);
  });

  test("a workspace this device isn't connected to isn't read", async () => {
    const { read } = setup();
    expect(await read({ ...request, workspaceId: "chws_other" })).toEqual({
      _tag: "NotRead",
      reason: "no Slack connection on this device",
    });
  });
});
