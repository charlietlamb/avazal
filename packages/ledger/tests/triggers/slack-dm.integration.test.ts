import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { LedgerSlackWhen } from "../../src/schema/trigger";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { AgentEcho } from "../support/agent-echo";
import { fakePermalink } from "../support/slack-fake";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  eventRows,
  fake,
  installWorkspace,
  message,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { rows } from "../support/test-store";
import {
  arm,
  match,
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "./trigger-support";

const layer = FireDispatchLive.pipe(
  Layer.provide(GmailFeedNone),
  Layer.provide(Layer.mergeAll(senderLayer, SemanticTriggerOff, AgentEcho)),
  Layer.provideMerge(triggerLayer)
);

const botEvent = {
  subtype: "bot_message",
  bot_id: "BDEPLOY",
  bot_profile: { app_id: "ADEPLOY" },
  text: "Release pull request opened",
  blocks: [
    {
      type: "section",
      text: { type: "mrkdwn", text: "View the release pull request" },
    },
  ],
};
const cases: readonly {
  name: string;
  events: LedgerSlackWhen["events"];
  bots?: boolean;
  edit?: boolean;
  beforeActivation?: boolean;
  reply?: boolean;
  event?: Record<string, unknown>;
  otherChannel?: boolean;
  ownApp?: boolean;
  expected?: string;
}[] = [
  {
    name: "a human post matches a legacy replies-only rule",
    events: { _tag: "Only", values: ["reply"] },
    expected: "messages.message",
  },
  {
    name: "a human reply matches a legacy messages-only rule",
    events: { _tag: "Only", values: ["message"] },
    reply: true,
    expected: "messages.reply",
  },
  {
    name: "a release app post sends one DM without a bot setting",
    events: { _tag: "Only", values: ["reply"] },
    event: botEvent,
    expected: "messages.message",
  },
  {
    name: "a release app reply sends one DM with the legacy bot setting off",
    events: { _tag: "Only", values: ["message"] },
    bots: false,
    reply: true,
    event: botEvent,
    expected: "messages.reply",
  },
  {
    name: "an Avazal app callback does not send a DM",
    events: { _tag: "Any" },
    ownApp: true,
  },
  {
    name: "an edit to an existing message is recorded without sending a DM",
    events: { _tag: "Any" },
    bots: true,
    edit: true,
  },
  {
    name: "a post from before activation is skipped even if received afterwards",
    events: { _tag: "Any" },
    beforeActivation: true,
  },
  {
    name: "a message from another recorded channel is skipped",
    events: { _tag: "Any" },
    otherChannel: true,
  },
];

it.live(layer)("signed Slack callback to owner DM", (test) => {
  for (const {
    name,
    events,
    bots,
    edit,
    beforeActivation,
    event,
    reply,
    otherChannel,
    ownApp,
    expected,
  } of cases) {
    test.effect(name, () =>
      Effect.gen(function* () {
        const org = uniqueId("org_slack_dm_");
        const slackUserId = uniqueId("U");
        const teamId = uniqueId("T");
        yield* installWorkspace(org, { teamId, bot: uniqueId("UBOT") });
        const workspace = yield* installWorkspace(org, {
          teamId,
          userId: OWNER_USER,
          slackUserId,
        });
        const channel = uniqueId("C");
        const incoming = otherChannel === true ? uniqueId("C") : channel;
        yield* chooseChannel(workspace, channel, { name: "shipped" });
        if (otherChannel === true) {
          yield* chooseChannel(workspace, incoming, { name: "other" });
        }
        const now = yield* nowMillis;
        const ts = slackTs(now, 2);
        const postedAt = Math.floor(Number(ts) * 1000);
        yield* arm(org, {
          since: new Date(
            postedAt + (beforeActivation ? 1000 : -1000)
          ).toISOString(),
          note: {
            name: "DM me on shipped",
            when: {
              sources: [
                {
                  _tag: "Message",
                  events,
                  conditions: [
                    { fieldId: "where", op: { _tag: "Is", values: [channel] } },
                  ],
                  bots,
                },
              ],
            },
          },
        });
        const posted = message(incoming, ts, "Deploy completed", {
          ...event,
          ...(ownApp
            ? { ...botEvent, bot_profile: { app_id: workspace.appId } }
            : {}),
          ...(reply === true ? { thread_ts: slackTs(now, 1) } : {}),
        });
        const callback = edit
          ? message(incoming, slackTs(now, 3), "", {
              subtype: "message_changed",
              previous_message: posted,
              message: {
                ...posted,
                text: "Deploy finished",
                edited: { ts: slackTs(now, 3) },
              },
            })
          : posted;
        const id = uniqueId("Ev");
        expect(
          yield* deliver(workspace, callback, { id, nowMillis: now })
        ).toEqual({ _tag: "ack", outcome: "accepted" });
        yield* drain;
        expect(yield* eventRows(org)).toEqual([
          expect.objectContaining({
            type: edit ? "slack.message.edited" : "slack.message.posted",
            subject: `slack:${incoming}:${ts}`,
          }),
        ]);
        expect(yield* match(org)).toBe(expected === undefined ? 0 : 1);
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        expect(
          yield* rows(
            sql`select cause, outcome, destination from ledger.fires where org_id = ${org}`
          )
        ).toEqual(
          expected === undefined
            ? []
            : [{ cause: expected, outcome: "sent", destination: "me" }]
        );
        expect(
          yield* deliver(workspace, callback, { id, nowMillis: now, retry: 1 })
        ).toEqual({ _tag: "ack", outcome: "duplicate" });
        yield* drain;
        expect(yield* match(org)).toBe(0);
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        const dms = fake.calls.filter(
          ({ method, params }) =>
            method === "chat.postMessage" &&
            params.get("channel") === slackUserId
        );
        expect(dms).toHaveLength(expected === undefined ? 0 : 1);
        if (expected !== undefined) {
          expect(dms[0]?.params.get("text")).toContain(
            fakePermalink(channel, ts)
          );
        }
      })
    );
  }
});
