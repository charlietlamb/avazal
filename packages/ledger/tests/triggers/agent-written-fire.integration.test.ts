import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  AgentTurn,
  AgentTurnFailed,
  type AgentTurnReply,
} from "../../src/agent/agent-turn";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { fakePermalink } from "../support/slack-fake";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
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

const turns: string[] = [];
const askers: unknown[] = [];
let answer: (
  message: string
) => Effect.Effect<AgentTurnReply, AgentTurnFailed> = () =>
  Effect.fail(new AgentTurnFailed({ reason: "unset" }));

const agent = Layer.succeed(AgentTurn, {
  run: (_, message, asker) => {
    turns.push(message);
    askers.push(asker);
    return answer(message);
  },
});

const layer = FireDispatchLive.pipe(
  Layer.provide(GmailFeedNone),
  Layer.provide(
    Layer.mergeAll(senderLayer, SemanticTriggerOff, agent, JevMeterLive)
  ),
  Layer.provideMerge(triggerLayer)
);

const INSTRUCTION =
  "whenever a message comes in on lab give me an overview of it in a dm in your own words";

const fireInLab = Effect.gen(function* () {
  const org = uniqueId("org_trigger_turn_");
  const slackUserId = uniqueId("U");
  const teamId = uniqueId("T");
  yield* installWorkspace(org, { teamId, bot: uniqueId("UBOT") });
  const workspace = yield* installWorkspace(org, {
    teamId,
    userId: OWNER_USER,
    slackUserId,
  });
  const channel = uniqueId("C");
  yield* chooseChannel(workspace, channel, { name: "lab" });
  const now = yield* nowMillis;
  const ts = slackTs(now, 2);
  yield* arm(org, {
    since: new Date(Number(ts) * 1000 - 1000).toISOString(),
    note: {
      name: "lab overview",
      prompt: INSTRUCTION,
      when: {
        sources: [
          {
            _tag: "Message",
            events: { _tag: "Any" },
            conditions: [
              { fieldId: "where", op: { _tag: "Is", values: [channel] } },
            ],
          },
        ],
      },
    },
  });
  yield* deliver(workspace, message(channel, ts, "the sky is blue"), {
    id: uniqueId("Ev"),
    nowMillis: now,
  });
  yield* drain;
  expect(yield* match(org)).toBe(1);
  yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
  const dms = fake.calls.filter(
    ({ method, params }) =>
      method === "chat.postMessage" && params.get("channel") === slackUserId
  );
  return {
    org,
    owner: { teamId, userId: slackUserId },
    dms: dms.map(({ params }) => ({
      link: fakePermalink(channel, ts),
      unfurl: params.get("unfurl_links"),
      text: params.get("text") ?? "",
    })),
  };
});

const settled = (org: string) =>
  rows<{ state: string; outcome: string | null; reason: string | null }>(
    sql`select state, outcome, reason from ledger.fires where org_id = ${org}`
  );

it.live(layer)("a trigger DM is written by the Slackbot agent", (test) => {
  test.effect("the agent's words are sent with the source link", () =>
    Effect.gen(function* () {
      turns.length = 0;
      answer = (sent) => {
        expect(sent).not.toContain("slack.com");
        return Effect.succeed({
          text: `hey, someone just posted in #lab: sky's blue, apparently. <LINK1|here's the thread>`,
          inputTokens: 900,
          outputTokens: 40,
        });
      };
      askers.length = 0;
      const {
        dms: [dm],
        owner,
      } = yield* fireInLab;
      const { link, text, unfurl } = dm ?? { link: "", text: "", unfurl: null };
      expect(unfurl).toBe("true");
      expect(turns).toHaveLength(1);
      expect(askers).toEqual([owner]);
      expect(turns[0]).toContain(INSTRUCTION);
      expect(turns[0]).toContain('"text": "the sky is blue"');
      expect(turns[0]).toContain('"channel": "#lab"');
      expect(text).toStartWith(
        "hey, someone just posted in #lab: sky's blue, apparently. <"
      );
      expect(text).toContain(link);
      expect(text).toEndWith("|here's the thread>");
    })
  );

  test.effect("a failed turn sends no template", () =>
    Effect.gen(function* () {
      turns.length = 0;
      answer = () => Effect.fail(new AgentTurnFailed({ reason: "down" }));
      const { dms } = yield* fireInLab;
      expect(turns).toHaveLength(1);
      expect(dms).toEqual([]);
    })
  );

  test.effect(
    "a turn that judges the condition unmet sends nothing and records why",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        const reason = "release PR is only open, nothing is live yet";
        answer = () =>
          Effect.succeed({
            text: "",
            held: reason,
            inputTokens: 900,
            outputTokens: 20,
          });
        const { dms, org } = yield* fireInLab;
        expect(turns).toHaveLength(1);
        expect(dms).toEqual([]);
        expect(yield* settled(org)).toEqual([
          { state: "done", outcome: "not_sent", reason },
        ]);
      })
  );
});
