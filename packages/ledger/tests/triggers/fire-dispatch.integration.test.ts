import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import {
  AgentTurn,
  AgentTurnFailed,
  type AgentTurnReply,
} from "../../src/agent/agent-turn";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { personOf } from "../../src/schema/person-of";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { INTERRUPTED } from "../../src/triggers/store/fires-repository";
import {
  changeTrigger,
  ownedTriggers,
} from "../../src/triggers/store/trigger-repository";
import { echoReply } from "../support/agent-echo";
import { type Call, postAsBot } from "../support/slack-fake";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { execute, rows } from "../support/test-store";
import { deployed, settle, shaOf } from "../work/deploy-support";
import {
  arm,
  botIn,
  botLeaves,
  withoutJoin,
  match,
  mentioning,
  OWNER_EMAIL,
  OWNER_USER,
  senderLayer,
  shipped,
  triggerLayer,
} from "./trigger-support";

const FastRetry = Layer.setConfigProvider(
  ConfigProvider.fromMap(
    new Map([["LEDGER_TRIGGER_BACKOFF", "1 millis"]])
  ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
);

const turns: { address: string; message: string }[] = [];
const agentDown = () => Effect.fail(new AgentTurnFailed({ reason: "off" }));
const echoing = (message: string) => Effect.succeed(echoReply(message));
let answer: (
  message: string
) => Effect.Effect<AgentTurnReply, AgentTurnFailed> = echoing;

const dispatchLayer = FireDispatchLive.pipe(
  Layer.provide(GmailFeedNone),
  Layer.provide(
    Layer.mergeAll(
      senderLayer,
      SemanticTriggerOff,
      Layer.succeed(AgentTurn, {
        run: (address, message) => {
          turns.push({ address, message });
          return answer(message);
        },
      }),
      JevMeterLive
    )
  ),
  Layer.provide(FastRetry),
  Layer.provideMerge(triggerLayer)
);

const dispatch = Effect.flatMap(FireDispatch, (fires) => fires.runOnce).pipe(
  Effect.orDie
);

interface Outcome {
  readonly delivery: { readonly channel: string; readonly ts: string } | null;
  readonly outcome: string | null;
  readonly reason: string | null;
  readonly state: string;
}

const outcomes = (org: string) =>
  rows<Outcome>(
    sql`select state, outcome, reason, delivery from ledger.fires where org_id = ${org} order by created_at, id`
  );

const postsTo = (channel?: string) =>
  fake.calls.filter(
    (call) =>
      call.method === "chat.postMessage" &&
      (channel === undefined || call.params.get("channel") === channel)
  );

const connect = (org: string, { bot = true, personal = true } = {}) =>
  Effect.gen(function* () {
    const teamId = uniqueId("T");
    const slackUserId = uniqueId("U");
    if (bot) {
      yield* installWorkspace(org, { teamId, bot: uniqueId("UBOT") });
    }
    if (personal) {
      yield* installWorkspace(org, { teamId, userId: OWNER_USER, slackUserId });
    }
    return slackUserId;
  }).pipe(Effect.orDie);

const settledBy = (org: string) =>
  Effect.map(
    rows<{
      destination: string;
      outcome: string | null;
      reason: string | null;
    }>(
      sql`select destination, outcome, reason from ledger.fires where org_id = ${org}`
    ),
    (found) =>
      Object.fromEntries(
        found.map(({ destination, outcome, reason }) => [
          destination,
          { outcome, reason },
        ])
      )
  );

const postedAfterShipping = (org: string, ...names: readonly string[]) =>
  Effect.gen(function* () {
    const channels = yield* botIn(org, ...names);
    yield* arm(org, { note: mentioning(channels) });
    const github = yield* shipped(org);
    expect(yield* match(org)).toBe(1);
    yield* dispatch;
    return { channels, github };
  });

const answering = <A, E, R>(
  reply: (call: Call, n: number) => ReturnType<typeof postAsBot>,
  body: Effect.Effect<A, E, R>
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      let n = 0;
      fake.handlers.set("chat.postMessage", (call) => reply(call, n++));
    }),
    () => body,
    () => Effect.sync(() => fake.handlers.delete("chat.postMessage"))
  );

const busy = { body: { ok: false, error: "service_unavailable" } };

const WRITTEN_FIRE =
  /^.+ <https:\/\/www\.avazal\.com\/chains\/wrk_\w+\|link1>$/;

const WRITTEN_PROBLEM =
  /^Trigger couldn't post <https:\/\/www\.avazal\.com\/triggers\/trg_\w+\|link1>$/;

const lastTurn = () => turns.at(-1)?.message ?? "";

const firedAndShipped = (org: string) =>
  Effect.gen(function* () {
    yield* arm(org);
    const github = yield* shipped(org);
    expect(yield* match(org)).toBe(1);
    return github;
  });

it.live(dispatchLayer)("fire dispatch", (test) => {
  test.effect("a customer-issue production deploy DMs its owner once", () =>
    Effect.gen(function* () {
      const org = "org_dm_sent";
      const user = yield* connect(org);
      const github = yield* firedAndShipped(org);
      yield* dispatch;
      const [settled] = yield* outcomes(org);
      expect(settled).toMatchObject({
        state: "done",
        outcome: "sent",
        reason: null,
        delivery: { channel: `D${user}` },
      });
      expect(Object.keys(yield* settledBy(org))).toEqual(["me"]);
      const [dm] = postsTo(user);
      expect(fake.bots.has(fake.tokens.get(dm?.token ?? "") ?? "")).toBe(true);
      expect(dm?.params.get("text")).toMatch(WRITTEN_FIRE);
      expect(lastTurn()).toContain(
        "<instruction>\nUpdate the customer it's fixed.\n</instruction>"
      );
      expect(lastTurn()).toContain('"key": "ENG-1"');
      expect(lastTurn()).toContain('"repo": "acme/app"');

      yield* github("deployment_status", deployed(8, shaOf(1), "success"));
      yield* settle(org);
      expect(yield* match(org)).toBe(0);
      yield* dispatch;
      expect(postsTo(user)).toHaveLength(1);
      expect(yield* outcomes(org)).toHaveLength(1);
    })
  );

  test.effect("a Slack hiccup is retried, then the DM is sent", () =>
    Effect.gen(function* () {
      const org = "org_dm_retried";
      const user = yield* connect(org);
      yield* firedAndShipped(org);
      yield* answering((call, n) => (n < 2 ? busy : postAsBot(call)), dispatch);
      expect(postsTo(user)).toHaveLength(3);
      expect((yield* outcomes(org))[0]).toMatchObject({ outcome: "sent" });
    })
  );

  test.effect("a Slack failure retries and ends not_sent with a reason", () =>
    Effect.gen(function* () {
      const org = "org_dm_failed";
      const user = yield* connect(org);
      yield* firedAndShipped(org);
      yield* answering(() => busy, dispatch);
      expect(postsTo(user)).toHaveLength(5);
      expect(yield* outcomes(org)).toEqual([
        {
          state: "done",
          outcome: "not_sent",
          reason: "slack:service_unavailable",
          delivery: null,
        },
      ]);
      yield* dispatch;
      expect(postsTo(user)).toHaveLength(5);
    })
  );

  test.effect("an owner without personal Slack is found by email", () =>
    Effect.gen(function* () {
      const org = "org_dm_by_email";
      const user = yield* connect(org, { personal: false });
      fake.emails.set(OWNER_EMAIL, user);
      yield* firedAndShipped(org);
      yield* dispatch;
      fake.emails.delete(OWNER_EMAIL);
      expect(postsTo(user)).toHaveLength(1);
      expect((yield* outcomes(org))[0]).toMatchObject({ outcome: "sent" });
    })
  );

  test.effect(
    "an owner Slack can't find ends not_sent: no_slack_connection",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_no_slack";
        yield* connect(org, { personal: false });
        yield* firedAndShipped(org);
        yield* dispatch;
        expect(yield* outcomes(org)).toEqual([
          {
            state: "done",
            outcome: "not_sent",
            reason: "no_slack_connection",
            delivery: null,
          },
        ]);
      })
  );

  test.effect(
    "no organization bot ends not_sent: slack_bot_not_connected",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_no_bot";
        const user = yield* connect(org, { bot: false });
        yield* firedAndShipped(org);
        yield* dispatch;
        expect(postsTo(user)).toHaveLength(0);
        expect((yield* outcomes(org))[0]).toMatchObject({
          outcome: "not_sent",
          reason: "slack_bot_not_connected",
        });
      })
  );

  test.effect(
    "a bot without chat:write ends not_sent: slack_reinstall_needed",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_old_bot";
        const user = yield* connect(org);
        yield* firedAndShipped(org);
        yield* answering(
          () => ({ body: { ok: false, error: "missing_scope" } }),
          Effect.zipRight(dispatch, dispatch)
        );
        const [, notice, ...more] = postsTo(user).map((call) =>
          call.params.get("text")
        );
        expect(more).toEqual([]);
        expect(notice).toMatch(WRITTEN_PROBLEM);
        expect(lastTurn()).toContain('"reason": "slack_reinstall_needed"');
        expect((yield* outcomes(org))[0]).toMatchObject({
          outcome: "not_sent",
          reason: "slack_reinstall_needed",
        });
      })
  );

  test.effect(
    "a queued legacy fire cannot send once its rule gains a condition",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_now_conditional";
        const user = yield* connect(org);
        yield* firedAndShipped(org);
        const db = yield* LedgerDatabase;
        const [trigger] = yield* ownedTriggers(db, org, personOf(OWNER_USER));
        if (trigger === undefined) {
          return yield* Effect.dieMessage("Expected a queued trigger");
        }
        yield* changeTrigger(db, org, trigger.id, {
          enabled: true,
          now: new Date("2026-12-08T00:00:00Z"),
          draft: {
            ...trigger.draft,
            condition: "Only after the production swap completed.",
          },
        });
        yield* dispatch;
        expect(postsTo(user)).toHaveLength(0);
        expect((yield* outcomes(org))[0]).toMatchObject({
          outcome: "not_sent",
          reason: "rule_changed",
        });
      })
  );

  test.effect(
    "an unreachable agent sends nothing and leaves the fire to retry",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_agent_down";
        const user = yield* connect(org);
        yield* firedAndShipped(org);
        answer = agentDown;
        yield* Effect.ensuring(
          dispatch,
          Effect.sync(() => {
            answer = echoing;
          })
        );
        expect(postsTo(user)).toHaveLength(0);
        expect((yield* outcomes(org))[0]).toMatchObject({
          outcome: null,
          delivery: null,
        });
      })
  );

  test.effect("a trigger turned off before delivery sends nothing", () =>
    Effect.gen(function* () {
      const org = "org_dm_off";
      const user = yield* connect(org);
      yield* firedAndShipped(org);
      yield* execute(
        sql`update ledger.triggers set enabled = false where org_id = ${org}`
      );
      yield* dispatch;
      expect(postsTo(user)).toHaveLength(0);
      expect((yield* outcomes(org))[0]).toMatchObject({
        outcome: "not_sent",
        reason: "trigger_off",
      });
    })
  );

  test.effect(
    "a note that mentions a channel posts there, not to its owner",
    () =>
      Effect.gen(function* () {
        const org = "org_post_one";
        const {
          channels: [team],
        } = yield* postedAfterShipping(org, "team");
        const id = team?.id ?? "";
        const before = postsTo().length;
        yield* dispatch;
        const [post, ...others] = postsTo().slice(before);
        expect(others).toEqual([]);
        expect(post?.params.get("channel")).toBe(id);
        expect(post?.params.get("text")).toMatch(WRITTEN_FIRE);
        expect(lastTurn()).toContain("Tell #team it's live.");
        expect(lastTurn()).toContain('"to": "channel"');
        expect(yield* settledBy(org)).toEqual({
          [id]: { outcome: "sent", reason: null },
        });
      })
  );

  test.effect(
    "a note that mentions two channels posts once to each, however often it ships",
    () =>
      Effect.gen(function* () {
        const org = "org_post_two";
        const { channels, github } = yield* postedAfterShipping(
          org,
          "team",
          "eng"
        );
        yield* dispatch;
        yield* github("deployment_status", deployed(8, shaOf(1), "success"));
        yield* settle(org);
        expect(yield* match(org)).toBe(0);
        yield* dispatch;
        for (const { id } of channels) {
          expect(postsTo(id)).toHaveLength(1);
        }
        expect(yield* settledBy(org)).toEqual(
          Object.fromEntries(
            channels.map(({ id }) => [id, { outcome: "sent", reason: null }])
          )
        );
      })
  );

  test.effect(
    "an ambiguous post settles maybe sent and is never resent, while the other channel posts",
    () =>
      Effect.gen(function* () {
        const org = "org_post_ambiguous";
        const {
          channels: [team, eng],
        } = yield* postedAfterShipping(org, "team", "eng");
        const lost = team?.id ?? "";
        const fine = eng?.id ?? "";
        yield* answering(
          (call) =>
            call.params.get("channel") === lost
              ? { body: { ok: false, error: "internal_error" } }
              : postAsBot(call),
          Effect.zipRight(dispatch, dispatch)
        );
        yield* dispatch;
        expect(postsTo(lost)).toHaveLength(1);
        expect(postsTo(fine)).toHaveLength(1);
        expect(yield* settledBy(org)).toEqual({
          [lost]: { outcome: "unknown", reason: "slack:internal_error" },
          [fine]: { outcome: "sent", reason: null },
        });
      })
  );

  test.effect(
    "a channel the bot left and can't rejoin, or that was archived, settles not_sent",
    () =>
      withoutJoin(
        Effect.gen(function* () {
          const org = "org_post_left";
          const {
            channels: [team, eng],
          } = yield* postedAfterShipping(org, "team", "eng");
          const left = team ?? { id: "", name: "" };
          const archived = eng?.id ?? "";
          yield* botLeaves(left);
          const channel = fake.channels.get(archived);
          if (channel !== undefined) {
            fake.channels.set(archived, { ...channel, isArchived: true });
          }
          yield* dispatch;
          yield* dispatch;
          expect(postsTo(left.id)).toHaveLength(0);
          expect(postsTo(archived)).toHaveLength(0);
          expect(yield* settledBy(org)).toEqual({
            [left.id]: { outcome: "not_sent", reason: "slack_not_in_channel" },
            [archived]: {
              outcome: "not_sent",
              reason: "slack_channel_unavailable",
            },
          });
        })
      )
  );

  test.effect(
    "a channel the bot can't join DMs the owner once, until a post succeeds or the trigger is edited",
    () =>
      withoutJoin(
        Effect.gen(function* () {
          const org = "org_post_broken";
          const owner = uniqueId("U");
          fake.emails.set(OWNER_EMAIL, owner);
          const {
            channels: [team],
          } = yield* postedAfterShipping(org, "team");
          const channel = team ?? { id: "", name: "" };
          const members = [...(fake.channels.get(channel.id)?.members ?? [])];
          const db = yield* LedgerDatabase;
          const [trigger] = yield* ownedTriggers(db, org, personOf(OWNER_USER));
          if (trigger === undefined) {
            return yield* Effect.dieMessage("Expected a trigger");
          }
          const refire = Effect.zipRight(
            execute(
              sql`update ledger.fires set state = 'pending', outcome = null, reason = null,
              attempts = 0 where org_id = ${org}`
            ),
            dispatch
          );
          const url = `https://www.avazal.com/triggers/${trigger.id}`;
          turns.length = 0;
          answer = (message) =>
            message.includes("Trigger couldn't post")
              ? Effect.succeed({
                  text: "i'm not in #team, so <LINK1|deploy alerts> couldn't post. type /invite @Avazal in #team",
                  inputTokens: 800,
                  outputTokens: 30,
                })
              : echoing(message);

          yield* botLeaves(channel);
          yield* dispatch;
          answer = echoing;
          expect(yield* settledBy(org)).toEqual({
            [channel.id]: {
              outcome: "not_sent",
              reason: "slack_not_in_channel",
            },
          });
          const asked = turns.find(({ address }) =>
            address.endsWith(":trigger_broken")
          );
          expect(asked?.message).toContain('"reason": "slack_not_in_channel"');
          expect(asked?.message).toContain('"postsTo": "#team"');
          expect(asked?.message).toContain("/invite @Avazal");
          expect(postsTo(owner).map((call) => call.params.get("text"))).toEqual(
            [
              `i'm not in #team, so <${url}|deploy alerts> couldn't post. type /invite @Avazal in #team`,
            ]
          );
          expect(
            yield* rows<{ reason: string; person_id: string }>(
              sql`select reason, person_id from ledger.bot_messages where org_id = ${org}`
            )
          ).toEqual([
            { reason: "trigger_broken", person_id: personOf(OWNER_USER) },
          ]);

          yield* refire;
          expect(postsTo(owner)).toHaveLength(1);

          fake.channels.get(channel.id)?.members.push(...members);
          yield* refire;
          expect(postsTo(channel.id)).toHaveLength(1);
          yield* botLeaves(channel);
          yield* refire;
          expect(postsTo(owner)).toHaveLength(2);

          yield* refire;
          expect(postsTo(owner)).toHaveLength(2);
          yield* changeTrigger(db, org, trigger.id, {
            enabled: true,
            now: new Date("2026-12-08T00:00:00Z"),
          });
          yield* refire;
          fake.emails.delete(OWNER_EMAIL);
          expect(postsTo(owner).at(-1)?.params.get("text")).toBe(
            `Trigger couldn't post <${url}|link1>`
          );
          expect(postsTo(owner)).toHaveLength(3);
        })
      )
  );

  test.effect("a retryable channel failure doesn't DM the owner", () =>
    Effect.gen(function* () {
      const org = "org_post_busy";
      const owner = uniqueId("U");
      fake.emails.set(OWNER_EMAIL, owner);
      const {
        channels: [team],
      } = yield* postedAfterShipping(org, "team");
      yield* answering(() => busy, dispatch);
      fake.emails.delete(OWNER_EMAIL);
      expect(yield* settledBy(org)).toEqual({
        [team?.id ?? ""]: {
          outcome: "not_sent",
          reason: "slack:service_unavailable",
        },
      });
      expect(postsTo(owner)).toHaveLength(0);
    })
  );

  test.effect(
    "a notice the owner can't receive is recorded once and not retried",
    () =>
      withoutJoin(
        Effect.gen(function* () {
          const org = "org_post_unreachable_owner";
          const {
            channels: [team],
          } = yield* postedAfterShipping(org, "team");
          yield* botLeaves(team ?? { id: "", name: "" });
          const before = postsTo().length;
          yield* dispatch;
          const [found] = yield* rows<{ broken: string[] }>(
            sql`select broken from ledger.triggers where org_id = ${org}`
          );
          expect(found?.broken).toEqual([`${team?.id}:slack_not_in_channel`]);
          expect(postsTo().length).toBe(before);
        })
      )
  );

  test.effect(
    "a send cut off mid-flight settles as maybe sent and never DMs again",
    () =>
      Effect.gen(function* () {
        const org = "org_dm_interrupted";
        const user = yield* connect(org);
        yield* firedAndShipped(org);
        yield* execute(
          sql`update ledger.fires set state = 'leased', outcome = 'unknown', attempts = 1,
            lease_token = 'crashed', lease_until = now() - interval '1 minute'
            where org_id = ${org}`
        );
        yield* dispatch;
        yield* dispatch;
        expect(postsTo(user)).toHaveLength(0);
        expect(yield* outcomes(org)).toEqual([
          {
            state: "done",
            outcome: "unknown",
            reason: INTERRUPTED,
            delivery: null,
          },
        ]);
      })
  );
});
