import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { Directory } from "../../src/api/directory";
import { personOf } from "../../src/schema/person-of";
import { SlackBotDmLive } from "../../src/sources/slack/api/slack-bot-dm";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { INTERRUPTED } from "../../src/triggers/store/fires-repository";
import { type Call, postAsBot } from "../support/slack-fake";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { execute, rows } from "../support/test-store";
import { deployed, settle, shaOf } from "../work/deploy-support";
import {
  arm,
  match,
  OWNER_USER,
  shipped,
  triggerLayer,
} from "./trigger-support";

const FastRetry = Layer.setConfigProvider(
  ConfigProvider.fromMap(
    new Map([["LEDGER_TRIGGER_BACKOFF", "1 millis"]])
  ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
);

const OWNER_EMAIL = "charlie@acme.test";

const OwnerDirectory = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () =>
      Effect.succeed({
        items: [
          {
            personId: personOf(OWNER_USER),
            name: "Charlie",
            email: OWNER_EMAIL,
            role: "owner",
          },
        ],
      }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

const dispatchLayer = FireDispatchLive.pipe(
  Layer.provide(SlackBotDmLive.pipe(Layer.provide(OwnerDirectory))),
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

const dmsTo = (slackUser: string) =>
  fake.calls.filter(
    (call) =>
      call.method === "chat.postMessage" &&
      call.params.get("channel") === slackUser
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

const HEADLINE = /^\*ENG-1\* .+ is live in production\.$/;
const FOOTER =
  /^acme\/app · <https:\/\/www\.avazal\.com\/chains\/wrk_\w+\|Open the chain>$/;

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
      const [dm] = dmsTo(user);
      expect(fake.bots.has(fake.tokens.get(dm?.token ?? "") ?? "")).toBe(true);
      expect(dm?.params.get("text")?.split("\n")).toEqual([
        expect.stringMatching(HEADLINE),
        "> Update the customer it's fixed.",
        expect.stringMatching(FOOTER),
      ]);

      yield* github("deployment_status", deployed(8, shaOf(1), "success"));
      yield* settle(org);
      expect(yield* match(org)).toBe(0);
      yield* dispatch;
      expect(dmsTo(user)).toHaveLength(1);
      expect(yield* outcomes(org)).toHaveLength(1);
    })
  );

  test.effect("a Slack hiccup is retried, then the DM is sent", () =>
    Effect.gen(function* () {
      const org = "org_dm_retried";
      const user = yield* connect(org);
      yield* firedAndShipped(org);
      yield* answering((call, n) => (n < 2 ? busy : postAsBot(call)), dispatch);
      expect(dmsTo(user)).toHaveLength(3);
      expect((yield* outcomes(org))[0]).toMatchObject({ outcome: "sent" });
    })
  );

  test.effect("a Slack failure retries and ends not_sent with a reason", () =>
    Effect.gen(function* () {
      const org = "org_dm_failed";
      const user = yield* connect(org);
      yield* firedAndShipped(org);
      yield* answering(() => busy, dispatch);
      expect(dmsTo(user)).toHaveLength(5);
      expect(yield* outcomes(org)).toEqual([
        {
          state: "done",
          outcome: "not_sent",
          reason: "slack:service_unavailable",
          delivery: null,
        },
      ]);
      yield* dispatch;
      expect(dmsTo(user)).toHaveLength(5);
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
      expect(dmsTo(user)).toHaveLength(1);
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
        expect(dmsTo(user)).toHaveLength(0);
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
          dispatch
        );
        expect(dmsTo(user)).toHaveLength(1);
        expect((yield* outcomes(org))[0]).toMatchObject({
          outcome: "not_sent",
          reason: "slack_reinstall_needed",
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
      expect(dmsTo(user)).toHaveLength(0);
      expect((yield* outcomes(org))[0]).toMatchObject({
        outcome: "not_sent",
        reason: "trigger_off",
      });
    })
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
        expect(dmsTo(user)).toHaveLength(0);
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
