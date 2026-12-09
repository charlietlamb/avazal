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

const POST_NOTE =
  'when a message containing "Blue/green swap completed" comes into lab, post a summary in #shipped of the features in the release and which customers can now use them';
const POSTED_AT = POST_NOTE.indexOf("#shipped");

const postNote = {
  prompt: POST_NOTE,
  refs: [
    {
      kind: "channel",
      id: SHIPPED,
      label: "shipped",
      start: POSTED_AT,
      end: POSTED_AT + "#shipped".length,
    },
  ],
};

const NOT_THE_SWAP = "no message text showing the swap completed";

const swapAnswer = (sent: string) => {
  if (sent.includes(SAVED)) {
    return Effect.succeed({
      text: "",
      postIn: ["#shipped"],
      inputTokens: 900,
      outputTokens: 20,
    });
  }
  return Effect.succeed(
    sent.includes('"text": "🔄 Blue/green swap completed"')
      ? {
          text: "the swap's live: AUT-310 invoice totals, which acme asked for. <LINK1|the swap>",
          inputTokens: 900,
          outputTokens: 40,
        }
      : { text: "", held: NOT_THE_SWAP, inputTokens: 900, outputTokens: 20 }
  );
};

const fireInLab = (
  note: object = { prompt: INSTRUCTION },
  text = "the sky is blue",
  botChannels: Record<string, string> = {},
  saved = false,
  restricted = false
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
    yield* chooseChannel(workspace, channel, { name: "lab", restricted });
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
      bot,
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
    "a confirmed swap posts once in the channel the note asks for, judged on the whole message with the owner's tools",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        askers.length = 0;
        answer = swapAnswer;
        const { org, owner, posted } = yield* fireInLab(
          postNote,
          "🔄 Blue/green swap completed",
          { shipped: SHIPPED },
          true
        );
        const before = fake.calls.length;
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        expect([...posted, ...postedIn(before)]).toEqual([SHIPPED]);
        expect(saves[0]).toContain('"channels": [\n    "#shipped"\n  ]');
        expect(turns).toHaveLength(1);
        expect(turns[0]).toContain('"text": "🔄 Blue/green swap completed"');
        expect(turns[0]).toContain('"to": "channel"');
        expect(askers).toEqual([owner]);
        expect(yield* settled(org)).toEqual([
          { state: "done", outcome: "sent", reason: null },
        ]);
        expect(
          yield* rows<{ destination: string }>(
            sql`select destination from ledger.fires where org_id = ${org}`
          )
        ).toEqual([{ destination: SHIPPED }]);
      })
  );

  test.effect("a message that isn't the swap posts nothing", () =>
    Effect.gen(function* () {
      turns.length = 0;
      answer = swapAnswer;
      const { org, posted } = yield* fireInLab(
        postNote,
        "deploy started",
        { shipped: SHIPPED },
        true
      );
      const before = fake.calls.length;
      yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
      expect([...posted, ...postedIn(before)]).toEqual([]);
      expect(yield* settled(org)).toEqual([
        { state: "done", outcome: "held", reason: NOT_THE_SWAP },
      ]);
    })
  );

  test.effect(
    "a message in a private channel is never reposted in another channel, and the owner hears why",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        answer = (sent) =>
          sent.includes(SAVED)
            ? swapAnswer(sent)
            : Effect.succeed({
                text: "your #shipped trigger can't repost from a private channel",
                inputTokens: 900,
                outputTokens: 20,
              });
        const { dms, org, posted } = yield* fireInLab(
          postNote,
          "🔄 Blue/green swap completed",
          { shipped: SHIPPED },
          true,
          true
        );
        const before = fake.calls.length;
        yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
        const after = postedIn(before);
        expect([...posted, ...after]).not.toContain(SHIPPED);
        expect(dms.length + after.length).toBe(1);
        expect(turns.join("\n")).not.toContain("🔄");
        expect(yield* settled(org)).toEqual([
          {
            state: "done",
            outcome: "not_sent",
            reason: "slack_source_private",
          },
        ]);
      })
  );

  test.effect("a channel the bot isn't in is joined before posting", () =>
    Effect.gen(function* () {
      const id = uniqueId("C");
      const name = `ops${id.toLowerCase()}`;
      fake.channels.set(id, {
        id,
        name,
        isPrivate: false,
        members: [],
        topic: "",
      });
      answer = (sent) =>
        Effect.succeed(
          sent.includes(SAVED)
            ? {
                text: "",
                postIn: [`#${name}`],
                inputTokens: 900,
                outputTokens: 20,
              }
            : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
        );
      const start = fake.calls.length;
      const { bot, org, posted, view } = yield* fireInLab(
        { prompt: `when a message comes into lab post it in #${name}` },
        "the sky is blue",
        {},
        true
      );
      const before = fake.calls.length;
      yield* Effect.flatMap(FireDispatch, (dispatch) => dispatch.runOnce);
      expect(view?.postIn).toEqual([{ id, name }]);
      expect([...posted, ...postedIn(before)]).toEqual([id]);
      expect(
        fake.calls
          .slice(start)
          .filter(({ method }) => method === "conversations.join")
          .map(({ params }) => params.get("channel"))
      ).toEqual([id]);
      expect(fake.channels.get(id)?.members).toEqual([bot]);
      expect(yield* settled(org)).toEqual([
        { state: "done", outcome: "sent", reason: null },
      ]);
    })
  );

  test.effect(
    "saving resolves a plain #channel the note asks to post in, and fires post there",
    () =>
      Effect.gen(function* () {
        turns.length = 0;
        const team = uniqueId("C");
        const name = `team${team.toLowerCase()}`;
        answer = (sent) =>
          Effect.succeed(
            sent.includes(SAVED)
              ? {
                  text: "",
                  postIn: [`#${name}`],
                  inputTokens: 900,
                  outputTokens: 20,
                }
              : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
          );
        const { org, posted, view } = yield* fireInLab(
          {
            prompt: `when a message comes into lab send a message to #${name}`,
          },
          "the sky is blue",
          { [name]: team },
          true
        );
        expect(view?.postIn).toEqual([{ id: team, name }]);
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
        ).toEqual([{ post_in: [{ id: team, name }] }]);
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
                  postIn: ["#nowhere"],
                  inputTokens: 900,
                  outputTokens: 20,
                }
              : { text: "new post in #lab", inputTokens: 900, outputTokens: 20 }
          );
        const { dms, org } = yield* fireInLab({
          prompt: "when a message comes into lab send a message to #nowhere",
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
