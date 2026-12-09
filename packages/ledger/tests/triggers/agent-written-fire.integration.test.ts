import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  AgentTurn,
  AgentTurnFailed,
  type AgentTurnReply,
} from "../../src/agent/agent-turn";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, PersonId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { Viewer } from "../../src/store/viewer";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { TriggerPostIn, TriggerPostInLive } from "../../src/triggers/post-in";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { readableTriggers } from "../../src/triggers/store/trigger-repository";
import { triggerView } from "../../src/triggers/trigger-views";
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
const saves: string[] = [];
const askers: unknown[] = [];
let answer: (
  message: string
) => Effect.Effect<AgentTurnReply, AgentTurnFailed> = () =>
  Effect.fail(new AgentTurnFailed({ reason: "unset" }));

const agent = Layer.succeed(AgentTurn, {
  run: (_, message, asker) => {
    if (message.includes(SAVED)) {
      saves.push(message);
    } else {
      turns.push(message);
      askers.push(asker);
    }
    return answer(message);
  },
});

const layer = Layer.merge(FireDispatchLive, TriggerPostInLive).pipe(
  Layer.provide(GmailFeedNone),
  Layer.provide(
    Layer.mergeAll(senderLayer, SemanticTriggerOff, agent, JevMeterLive)
  ),
  Layer.provideMerge(triggerLayer)
);

const OWNER = PersonId.make(personOf(OWNER_USER));

const save = (org: string) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const [found] = yield* readableTriggers(db, org, OWNER).pipe(Effect.orDie);
    const postIn = yield* TriggerPostIn;
    if (found === undefined) {
      return yield* Effect.dieMessage("no trigger armed");
    }
    return yield* Effect.provideService(
      postIn.saved(triggerView(found)),
      Viewer,
      {
        orgId: OrganizationId.make(org),
        principal: OWNER_USER,
        person: OWNER,
        role: "owner",
      }
    );
  });

const INSTRUCTION =
  "whenever a message comes in on lab give me an overview of it in a dm in your own words";

const SWAP_NOTE =
  'when a new message comes into lab can u dm me and lmk all the features that in the latest release reported in #shipped here and the ones that customers can now use if something is related to a customer and u tell me which customer so we can let them know the swap message should contain: "🔄 Blue/green swap completed" for reference';

const SHIPPED = "C0SHIPPED1";
const SHIPPED_AT = SWAP_NOTE.indexOf("#shipped");

const swapNote = {
  prompt: SWAP_NOTE,
  refs: [
    {
      kind: "channel",
      id: SHIPPED,
      label: "shipped",
      start: SHIPPED_AT,
      end: SHIPPED_AT + "#shipped".length,
    },
  ],
};

const SAVED = '"event": "trigger_saved"';

const fireInLab = (
  note: object = { prompt: INSTRUCTION },
  text = "the sky is blue",
  botChannels: Record<string, string> = {},
  saved = false
) =>
  Effect.gen(function* () {
    saves.length = 0;
    const org = uniqueId("org_trigger_turn_");
    const slackUserId = uniqueId("U");
    const teamId = uniqueId("T");
    const bot = uniqueId("UBOT");
    yield* installWorkspace(org, { teamId, bot });
    for (const [name, id] of Object.entries(botChannels)) {
      fake.channels.set(id, {
        id,
        name,
        isPrivate: false,
        members: [bot],
        topic: "",
      });
    }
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
        ...note,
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
    const view = saved ? yield* save(org) : undefined;
    const before = fake.calls.length;
    yield* deliver(workspace, message(channel, ts, text), {
      id: uniqueId("Ev"),
      nowMillis: now,
    });
    yield* drain;
    expect(yield* match(org)).toBe(1);
    yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
    const posts = fake.calls
      .slice(before)
      .filter(({ method }) => method === "chat.postMessage");
    return {
      org,
      view,
      owner: { teamId, userId: slackUserId },
      posted: posts.map(({ params }) => params.get("channel")),
      dms: posts
        .filter(({ params }) => params.get("channel") === slackUserId)
        .map(({ params }) => ({
          link: fakePermalink(channel, ts),
          unfurl: params.get("unfurl_links"),
          text: params.get("text") ?? "",
        })),
    };
  });

const postedIn = (before: number) =>
  fake.calls
    .slice(before)
    .filter(({ method }) => method === "chat.postMessage")
    .map(({ params }) => params.get("channel"));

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
      } = yield* fireInLab();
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
      const { dms } = yield* fireInLab();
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
        const { dms, org } = yield* fireInLab();
        expect(turns).toHaveLength(1);
        expect(dms).toEqual([]);
        expect(yield* settled(org)).toEqual([
          { state: "done", outcome: "held", reason },
        ]);
      })
  );

  test.effect(
    "a channel the note mentions is context: the owner's turn sees the message and DMs them",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        askers.length = 0;
        answer = () =>
          Effect.succeed({
            text: "the blue/green swap is done, here's what shipped. <LINK1|the post>",
            inputTokens: 900,
            outputTokens: 40,
          });
        const { dms, owner, posted } = yield* fireInLab(
          swapNote,
          "🔄 Blue/green swap completed"
        );
        expect(saves).toHaveLength(1);
        expect(turns[0]).toContain(`"text": "🔄 Blue/green swap completed"`);
        expect(askers).toEqual([owner]);
        expect(turns[0]).toContain('"to": "owner"');
        expect(posted).toEqual([owner.userId]);
        expect(dms).toHaveLength(1);
      })
  );

  test.effect(
    "a note that asks to post in a channel posts there, written without the owner's data",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        askers.length = 0;
        const prompt =
          "when a message comes into lab post a summary in #shipped";
        const at = prompt.indexOf("#shipped");
        answer = (sent) =>
          Effect.succeed(
            sent.includes(SAVED)
              ? {
                  text: "",
                  postIn: ["#shipped"],
                  inputTokens: 900,
                  outputTokens: 20,
                }
              : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
          );
        const { org } = yield* fireInLab(
          {
            prompt,
            refs: [
              {
                kind: "channel",
                id: SHIPPED,
                label: "shipped",
                start: at,
                end: at + "#shipped".length,
              },
            ],
          },
          "secret plans",
          { shipped: SHIPPED }
        );
        const before = fake.calls.length;
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        expect(postedIn(before)).toEqual([SHIPPED]);
        expect(askers).toEqual([undefined]);
        expect(saves[0]).toContain('"channels": [\n    "#shipped"\n  ]');
        expect(turns[0]).toContain('"to": "channel"');
        expect(turns[0]).not.toContain("secret plans");
        expect(
          yield* rows<{ destination: string }>(
            sql`select destination from ledger.fires where org_id = ${org}`
          )
        ).toEqual([{ destination: SHIPPED }]);
      })
  );

  test.effect(
    "saving resolves a plain #channel the note asks to post in, and fires post there",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        const team = uniqueId("C");
        answer = (sent) =>
          Effect.succeed(
            sent.includes(SAVED)
              ? {
                  text: "",
                  postIn: ["#team"],
                  inputTokens: 900,
                  outputTokens: 20,
                }
              : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
          );
        const { org, posted, view } = yield* fireInLab(
          { prompt: "when a message comes into lab send a message to #team" },
          "the sky is blue",
          { team },
          true
        );
        expect(view?.postIn).toEqual([{ id: team, name: "team" }]);
        const before = fake.calls.length;
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        expect(postedIn(before)).toEqual([team]);
        expect(saves).toHaveLength(1);
        expect(
          yield* rows<{ destination: string }>(
            sql`select destination from ledger.fires where org_id = ${org}`
          )
        ).toEqual([{ destination: team }]);
        expect(posted).toEqual([]);
        expect(
          yield* rows<{ post_in: unknown }>(
            sql`select post_in from ledger.triggers where org_id = ${org}`
          )
        ).toEqual([{ post_in: [{ id: team, name: "team" }] }]);
      })
  );

  test.effect(
    "a plain #channel with no such workspace channel falls back to a DM",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        answer = (sent) =>
          Effect.succeed(
            sent.includes(SAVED)
              ? {
                  text: "",
                  postIn: ["#team"],
                  inputTokens: 900,
                  outputTokens: 20,
                }
              : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
          );
        const { dms, org } = yield* fireInLab({
          prompt: "when a message comes into lab send a message to #team",
        });
        expect(dms).toHaveLength(1);
        expect(
          yield* rows<{ post_in: unknown }>(
            sql`select post_in from ledger.triggers where org_id = ${org}`
          )
        ).toEqual([{ post_in: [] }]);
      })
  );
});
