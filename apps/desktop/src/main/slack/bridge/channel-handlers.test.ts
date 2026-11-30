import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import type { FakeWorkspace } from "../slack-fake-workspace";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const target = { workspaceId: "chws_1", conversationId: "C0LAB" };

const setup = (workspace: FakeWorkspace, signedOut = false) => {
  const slack = makeFakeSlack({ channels: [], workspace, signedOut });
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

describe("channel details through the session", () => {
  test("reads which workspace bots Slack shows as agents", async () => {
    const { ask, called } = setup({
      apps: [
        { id: "A1", is_shown_as_agent: true, bot_user: { id: "U0DEVIN" } },
        { id: "A2", is_shown_as_agent: false, bot_user: { id: "U0GITHUB" } },
        { id: "A3", is_shown_as_agent: true },
      ],
    });
    expect(
      await ask({ _tag: "ReadAgentMembers", workspaceId: target.workspaceId })
    ).toEqual({ _tag: "Done", value: ["U0DEVIN"] });
    expect(called("aiApps.list")[0]?.channel).toBeUndefined();
  });

  test("names automations from the trigger, falling back to the workflow", async () => {
    const { ask } = setup({
      triggers: [
        { id: "Ft1", name: "Standup", description: "Daily" },
        { id: "Ft2", workflow: { title: "Onboard" } },
        { id: "Ft3" },
      ],
    });
    expect(await ask({ _tag: "ReadChannelAutomations", ...target })).toEqual({
      _tag: "Done",
      value: [
        { id: "Ft1", name: "Standup", description: "Daily" },
        { id: "Ft2", name: "Onboard", description: "" },
        { id: "Ft3", name: "Untitled workflow", description: "" },
      ],
    });
  });

  test("reads posting and huddle preferences", async () => {
    const { ask } = setup({
      channelPrefs: {
        who_can_post: { type: ["ra"] },
        can_huddle: true,
        enable_at_channel: false,
      },
    });
    expect(await ask({ _tag: "ReadChannelPrefs", ...target })).toEqual({
      _tag: "Done",
      value: {
        whoCanPost: ["ra"],
        canThread: [],
        canHuddle: true,
        canUploadFiles: false,
        atChannel: false,
      },
    });
  });

  test("converting to private passes Slack's refusal through as not done", async () => {
    expect(
      await setup({ canConvert: true }).ask({
        _tag: "ConvertToPrivate",
        ...target,
      })
    ).toEqual({ _tag: "Done" });
    expect(
      await setup({ canConvert: false }).ask({
        _tag: "ConvertToPrivate",
        ...target,
      })
    ).toEqual({
      _tag: "NotDone",
      reason: "restricted_action",
      method: "conversations.convertToPrivate",
    });
  });

  test("says why when this device has no Slack session", async () => {
    expect(
      await setup({}, true).ask({ _tag: "ReadChannelAutomations", ...target })
    ).toEqual({ _tag: "NotDone", reason: "no Slack session" });
  });

  test("marks a thread read up to a reply through Slack's thread cursor", async () => {
    const { ask, called } = setup({});
    expect(
      await ask({
        _tag: "MarkThreadRead",
        ...target,
        rootId: "1700000000.000100",
        messageId: "1700000000.000300",
      })
    ).toEqual({ _tag: "Done", value: undefined });
    expect(called("subscriptions.thread.mark")[0]).toMatchObject({
      channel: "C0LAB",
      thread_ts: "1700000000.000100",
      ts: "1700000000.000300",
      read: "1",
    });
  });
});
