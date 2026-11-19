import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import type { FakeWorkspace } from "../slack-fake-workspace";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const typed = (text: string) => ({
  blocks: [
    { _tag: "Section" as const, inlines: [{ _tag: "Text" as const, text }] },
  ],
});

const target = {
  workspaceId: "chws_1",
  conversationId: "C0LAB",
  threadRootId: null,
};

const workspace: FakeWorkspace = {
  commands: {
    "/who": { name: "/who", desc: "List users", usage: "", type: "core" },
    "/giphy": {
      name: "/giphy",
      desc: "Post a GIF",
      usage: "[text]",
      type: "app",
      app_name: "Giphy",
    },
  },
  commandReplies: { "/who": "Users here: <@U1>...and you!" },
};

const setup = () => {
  const slack = makeFakeSlack({ channels: [], workspace });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: makeFakeServer({ channels: [] }).layer,
  });
  const ask = (input: SlackRequestInput) =>
    runWithTestClock(askBridge(input), layer);
  const called = (method: string) =>
    slack.calls.filter((call) => call.method === method).map((c) => c.params);
  return { ask, called };
};

describe("slash commands through the session", () => {
  test("lists the workspace's commands with the app that owns each", async () => {
    const { ask } = setup();
    expect(
      await ask({ _tag: "ListCommands", workspaceId: target.workspaceId })
    ).toEqual({
      _tag: "Done",
      value: [
        { name: "/who", description: "List users", usage: "", app: null },
        {
          name: "/giphy",
          description: "Post a GIF",
          usage: "[text]",
          app: "Giphy",
        },
      ],
    });
  });

  test("runs a command in the channel and thread it was typed in", async () => {
    const { ask, called } = setup();
    expect(
      await ask({
        _tag: "RunCommand",
        ...target,
        threadRootId: "1800000000.000100",
        content: typed("/giphy hi"),
      })
    ).toEqual({ _tag: "Done", value: { reply: null } });
    expect(called("chat.command")[0]).toMatchObject({
      channel: "C0LAB",
      command: "/giphy",
      text: "hi",
      thread_ts: "1800000000.000100",
    });
  });

  test("mentions in the command reach Slack as Slack writes them", async () => {
    const { ask, called } = setup();
    await ask({
      _tag: "RunCommand",
      ...target,
      content: {
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "/giphy hi " },
              { _tag: "MemberMention", memberId: "U1" },
            ],
          },
        ],
      },
    });
    expect(called("chat.command")[0]).toMatchObject({
      command: "/giphy",
      text: "hi <@U1>",
    });
  });

  test("Slack's inline answer comes back as Slackbot's private reply", async () => {
    const { ask } = setup();
    const answer = await ask({
      _tag: "RunCommand",
      ...target,
      content: typed("/who"),
    });
    expect(answer).toMatchObject({
      _tag: "Done",
      value: {
        reply: {
          conversationId: "C0LAB",
          threadRootId: null,
          botId: null,
          message: { author: { _tag: "App", name: "Slackbot" } },
        },
      },
    });
  });

  test("an unknown command is refused rather than posted as text", async () => {
    const { ask } = setup();
    expect(
      await ask({
        _tag: "RunCommand",
        ...target,
        content: typed("/nope"),
      })
    ).toMatchObject({ _tag: "NotDone" });
  });

  test("a button press goes to the app that sent the private message", async () => {
    const { ask, called } = setup();
    expect(
      await ask({
        _tag: "PressAppAction",
        workspaceId: target.workspaceId,
        conversationId: target.conversationId,
        messageId: "1795094526.000200",
        botId: "B1",
        action: {
          actionId: "shuffle",
          blockId: "giphy",
          label: "Shuffle",
          value: "shuffle",
        },
      })
    ).toMatchObject({ _tag: "Done" });
    const params = called("blocks.actions")[0] ?? {};
    expect(params.service_id).toBe("B1");
    expect(JSON.parse(params.container ?? "{}")).toEqual({
      type: "message",
      message_ts: "1795094526.000200",
      channel_id: "C0LAB",
      is_ephemeral: true,
    });
    expect(JSON.parse(params.actions ?? "[]")).toMatchObject([
      { action_id: "shuffle", block_id: "giphy", value: "shuffle" },
    ]);
  });
});
