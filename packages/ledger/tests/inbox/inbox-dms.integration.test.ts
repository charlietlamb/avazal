import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import {
  Clock,
  ConfigProvider,
  Effect,
  Layer,
  TestClock,
  TestContext,
  TestServices,
} from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { InboxDms } from "../../src/inbox/inbox-dms";
import { InboxSettingsStore } from "../../src/inbox/inbox-settings";
import { InboxStore } from "../../src/inbox/inbox-store";
import { InboxDmsLive } from "../../src/inbox/store/inbox-dms-live";
import { InboxSettingsStoreLive } from "../../src/inbox/store/inbox-settings-live";
import { setMuted, setQuiet } from "../../src/inbox/store/push-controls";
import { AskId, OrganizationId } from "../../src/schema/ids";
import type { AskReason } from "../../src/schema/inbox";
import { personOf } from "../../src/schema/person-of";
import { sentReport } from "../../src/sent/store/sent-report";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { Viewer } from "../../src/store/viewer";
import { asksOf, deriveAsks } from "../asks/ask-support";
import { answerWith, judgeAll, judgeStores } from "../asks/judge-support";
import {
  ACK,
  askInSlack,
  slackPost,
  timestamp,
} from "../asks/slack-reply-support";
import { AgentEcho, echo } from "../support/agent-echo";
import { fakePermalink } from "../support/slack-fake";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { execute, rows } from "../support/test-store";
import {
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "../triggers/trigger-support";
import { ask, CHARLIE, join, post } from "./inbox-support";

const layerWith = (digestHour: number, realtimePerHour = 3) =>
  Layer.mergeAll(
    InboxDmsLive.pipe(
      Layer.provide(senderLayer),
      Layer.provide(AgentEcho),
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromMap(
            new Map([
              ["LEDGER_DIGEST_HOUR", String(digestHour)],
              ["LEDGER_REALTIME_PUSHES_PER_HOUR", String(realtimePerHour)],
            ])
          )
        )
      )
    ),
    InboxSettingsStoreLive.pipe(Layer.provide(JevMeterLive))
  ).pipe(Layer.provideMerge(triggerLayer));

const NEVER = 24;
const MIDNIGHT = 0;
const TWO_MINUTES_AGO = -120_000;
const TEN_MINUTES_AGO = -600_000;

const OWNER = personOf(OWNER_USER);

const asOwner = (org: string) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(org),
    principal: OWNER,
    person: OWNER,
  });

const settings = (org: string) =>
  Effect.flatMap(InboxSettingsStore, (store) => store.get).pipe(
    asOwner(org),
    Effect.orDie
  );

const backdate = (org: string) =>
  Effect.all([
    execute(sql`update ledger.inbox_settings
      set slack_dms_at = slack_dms_at - interval '5 minutes'
      where org_id = ${org} and slack_dms_at is not null`),
    execute(sql`update ledger.slack_connections
      set dms_from = dms_from - interval '5 minutes'
      where org_id = ${org}`),
  ]);

const toggle = (org: string, slackDms: boolean) =>
  Effect.flatMap(InboxSettingsStore, (store) =>
    store.set({ sensitivity: "quiet", note: "", slackDms })
  ).pipe(asOwner(org), Effect.orDie);

const dmsOn = (org: string, slackDms: boolean) =>
  Effect.tap(toggle(org, slackDms), () => backdate(org));

const markDone = (org: string, ask: AskId) =>
  Effect.flatMap(InboxStore, (store) => store.mark({ ask, mark: "done" })).pipe(
    asOwner(org),
    Effect.orDie
  );

const startDigestClock = Effect.flatMap(
  TestServices.provideLive(Clock.currentTimeMillis),
  TestClock.setTime
);

const pass = Effect.flatMap(InboxDms, (dms) => dms.runOnce).pipe(Effect.orDie);

const tsOf = (n: number) => `${1_700_000_000 + n}.000100`;

const asked = (
  org: string,
  n: number,
  reason: AskReason = "mention",
  offsetMs = TWO_MINUTES_AGO
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const at = new Date(now + offsetMs).toISOString();
    const event = yield* post(org, `slack:C1/${n}.000`, undefined, {
      at,
      text: `@charlie can you check invoice ${n}?`,
      url: `https://slack.com/app_redirect?team=T1&channel=C1&message_ts=${tsOf(n)}`,
    });
    const id = AskId.make(`ask_${String(n).padStart(26, "0")}`);
    yield* ask(org, { id, event, reason, root: `slack:C1/${n}.000` });
    return id;
  });

const dmsTo = (slackUserId: string) =>
  fake.calls
    .filter(
      ({ method, params }) =>
        method === "chat.postMessage" && params.get("channel") === slackUserId
    )
    .map(({ params }) => params.get("text") ?? "");

const connect = (org: string) =>
  Effect.gen(function* () {
    const teamId = uniqueId("T");
    const slackUserId = uniqueId("U");
    yield* installWorkspace(org, { teamId, bot: uniqueId("UBOT") });
    yield* installWorkspace(org, { teamId, userId: OWNER_USER, slackUserId });
    yield* join(org, CHARLIE, OWNER);
    return slackUserId;
  });

const dmRows = (org: string) =>
  rows(
    sql`select ask_id, mode, outcome, reason from ledger.inbox_dms where org_id = ${org} order by ask_id`
  );

const sent = (ask_id: string, mode = "realtime") => ({
  ask_id,
  mode,
  outcome: "sent",
  reason: null,
});

const held = (ask_id: string, reason: string, mode = "realtime") => ({
  ask_id,
  mode,
  outcome: "held",
  reason,
});

it.live(layerWith(NEVER))("inbox Slack pushes in real time", (test) => {
  test.effect("a mention pushes once; a thread item waits for the digest", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_");
      const slackUserId = yield* connect(org);
      expect(yield* settings(org)).toMatchObject({
        slackDms: true,
        slackConnected: true,
      });

      yield* asked(org, 1, "mention", TEN_MINUTES_AGO);
      expect(yield* pass).toBe(0);

      expect(yield* dmsOn(org, true)).toMatchObject({ slackDms: true });
      const mention = yield* asked(org, 2);
      const thread = yield* asked(org, 3, "thread");
      const fresh = yield* asked(org, 13, "mention", 0);
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);

      const texts = dmsTo(slackUserId);
      expect(texts).toHaveLength(1);
      expect(echo.turns.at(-1)).toContain("Needs you now");
      expect(echo.turns.at(-1)).toContain("invoice 2");
      expect(echo.turns.at(-1)).not.toContain("https://");
      expect(texts[0]).toContain("Needs you now");
      expect(texts[0]).toContain(`<${fakePermalink("C1", tsOf(2))}|`);
      expect(texts[0]).toContain(`/inbox?open=${mention}|`);
      expect(texts[0]).not.toContain("app_redirect");
      expect(yield* dmRows(org)).toEqual([
        sent(mention),
        held(thread, "awaiting_digest", "digest"),
        held(fresh, "too_fresh"),
      ]);
      expect(
        yield* rows(
          sql`select person_id, reason, refs from ledger.bot_messages where org_id = ${org}`
        )
      ).toEqual([
        { person_id: OWNER, reason: "inbox.realtime", refs: [mention] },
      ]);

      yield* dmsOn(org, false);
      yield* asked(org, 4);
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(1);
    })
  );

  test.effect("a muted thread and a quiet person get no pushes", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_mute_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const db = yield* LedgerDatabase;

      const muted = yield* asked(org, 5);
      yield* setMuted(db, org, OWNER, [muted], true, new Date()).pipe(
        Effect.orDie
      );
      expect(yield* pass).toBe(0);

      yield* setQuiet(db, org, OWNER, new Date(Date.now() + 3_600_000)).pipe(
        Effect.orDie
      );
      const quiet = yield* asked(org, 6);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([
        held(muted, "muted"),
        held(quiet, "quiet"),
      ]);

      yield* setQuiet(db, org, OWNER, null).pipe(Effect.orDie);
      expect(yield* pass).toBe(1);
      expect(dmsTo(slackUserId)).toHaveLength(1);

      yield* setMuted(db, org, OWNER, [muted], false, new Date()).pipe(
        Effect.orDie
      );
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([sent(muted), sent(quiet)]);
    })
  );

  test.effect(
    "the report counts sends, holds and threads muted after a push",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_report_");
        yield* connect(org);
        yield* dmsOn(org, true);
        const db = yield* LedgerDatabase;
        const pushed = yield* asked(org, 14);
        yield* asked(org, 15, "thread");
        expect(yield* pass).toBe(1);
        yield* setMuted(db, org, OWNER, [pushed], true, new Date()).pipe(
          Effect.orDie
        );

        const report = yield* sentReport(
          db,
          org,
          new Date(Date.now() + TEN_MINUTES_AGO)
        ).pipe(Effect.orDie);
        expect(report.holds).toEqual([
          { person_id: OWNER, reason: "awaiting_digest", items: 1 },
        ]);
        expect(report.mutes).toEqual([{ person_id: OWNER, threads: 1 }]);
        expect(report.sends).toEqual([
          {
            person_id: OWNER,
            reason: "inbox.realtime",
            messages: 1,
            linked: 1,
            chars: expect.any(Number),
          },
        ]);
      })
  );

  test.effect("without a Slack connection the toggle sends nothing", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_off_");
      yield* join(org, CHARLIE, OWNER);
      yield* dmsOn(org, true);
      expect(yield* settings(org)).toMatchObject({
        slackDms: true,
        slackConnected: false,
      });
      yield* asked(org, 7);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([]);
    })
  );
});

it.live(layerWith(NEVER))("inbox Slack pushes by default", (test) => {
  test.effect("a connected person gets pushes for new asks only", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_default_");
      const slackUserId = yield* connect(org);
      yield* backdate(org);
      yield* asked(org, 20, "mention", TEN_MINUTES_AGO);
      const mention = yield* asked(org, 21);
      const thread = yield* asked(org, 22, "thread");
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect(yield* dmRows(org)).toEqual([
        sent(mention),
        held(thread, "awaiting_digest", "digest"),
      ]);
    })
  );

  test.effect("an explicit off gets nothing, and back on starts from now", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_optout_");
      const slackUserId = yield* connect(org);
      yield* backdate(org);
      yield* toggle(org, false);
      expect(yield* settings(org)).toMatchObject({ slackDms: false });
      yield* asked(org, 23);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([]);

      expect(yield* toggle(org, true)).toMatchObject({ slackDms: true });
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(0);
      expect(yield* dmRows(org)).toEqual([]);
    })
  );

  test.effect("a person without a Slack connection gets nothing", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_nodm_");
      yield* join(org, CHARLIE, OWNER);
      yield* asked(org, 25);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([]);
    })
  );

  test.effect("an existing opt-in keeps its own start", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_legacy_");
      const slackUserId = yield* connect(org);
      yield* execute(sql`insert into ledger.inbox_settings
        (org_id, person_id, sensitivity, note, picks, slack_dms_at, updated_at)
        values (${org}, ${OWNER}, 'quiet', '', '{}'::jsonb, now() - interval '1 hour', now())`);
      yield* dmsOn(org, true);
      const [saved] = yield* rows(
        sql`select slack_dms_at < now() - interval '1 hour' as kept
          from ledger.inbox_settings where org_id = ${org}`
      );
      expect(saved).toEqual({ kept: true });
      const older = yield* asked(org, 26, "mention", -1_800_000);
      expect(yield* pass).toBe(1);
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect(yield* dmRows(org)).toEqual([sent(older)]);
    })
  );
});

it.live(layerWith(NEVER, 1))("inbox Slack push rate limit", (test) => {
  test.effect("past the hourly limit mentions wait for the digest", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_rate_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      yield* asked(org, 8);
      expect(yield* pass).toBe(1);
      const capped = yield* asked(org, 9);
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect((yield* dmRows(org))[1]).toEqual(held(capped, "rate_limited"));
    })
  );

  test.effect("an unreachable agent sends nothing and records why", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_down_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const mention = yield* asked(org, 14);
      echo.down = true;
      const pushed = yield* Effect.ensuring(
        pass,
        Effect.sync(() => {
          echo.down = false;
        })
      );
      expect(pushed).toBe(1);
      expect(dmsTo(slackUserId)).toHaveLength(0);
      expect(yield* dmRows(org)).toEqual([
        {
          ask_id: mention,
          mode: "realtime",
          outcome: "not_sent",
          reason: "agent_unavailable",
        },
      ]);
    })
  );
});

it.live(layerWith(MIDNIGHT))("inbox Slack digest", (test) => {
  test.effect(
    "an empty pass after resolving an ask leaves the digest open",
    () =>
      Effect.gen(function* () {
        yield* startDigestClock;
        const org = uniqueId("org_inbox_dms_empty_digest_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const resolved = yield* asked(org, 41, "thread");
        yield* markDone(org, resolved);
        yield* pass;
        expect(yield* dmRows(org)).toEqual([]);
        expect(dmsTo(slackUserId)).toEqual([]);

        const open = yield* asked(org, 42, "thread");
        yield* pass;
        expect(yield* dmRows(org)).toEqual([sent(open, "digest")]);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`/inbox?open=${open}|`);
        expect(texts[0]).not.toContain(resolved);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a due digest waits for a fresh routine ask and retries the same day",
    () =>
      Effect.gen(function* () {
        yield* startDigestClock;
        const org = uniqueId("org_inbox_dms_digest_hold_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const fresh = yield* asked(org, 12, "thread", -10_000);

        yield* pass;
        expect(dmsTo(slackUserId)).toEqual([]);
        expect(yield* dmRows(org)).toEqual([
          held(fresh, "too_fresh", "digest"),
        ]);

        yield* TestClock.adjust("1 minute");
        yield* pass;
        yield* pass;
        expect(dmsTo(slackUserId)).toHaveLength(1);
        expect(yield* dmRows(org)).toEqual([sent(fresh, "digest")]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a partial digest retries deferred asks without resending earlier asks",
    () =>
      Effect.gen(function* () {
        yield* startDigestClock;
        const org = uniqueId("org_inbox_dms_partial_digest_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const eligible = yield* asked(org, 15, "thread");
        const deferred = yield* asked(org, 16, "thread", -10_000);

        yield* pass;
        yield* pass;
        expect(dmsTo(slackUserId)).toHaveLength(1);
        expect(yield* dmRows(org)).toEqual([
          sent(eligible, "digest"),
          held(deferred, "too_fresh", "digest"),
        ]);

        yield* TestClock.adjust("1 minute");
        const later = yield* asked(org, 17, "thread");
        yield* pass;
        yield* pass;
        expect(yield* dmRows(org)).toEqual([
          sent(eligible, "digest"),
          sent(deferred, "digest"),
          sent(later, "digest"),
        ]);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(2);
        expect(texts[0]).toContain("invoice 15");
        expect(texts[0]).not.toContain("invoice 16");
        expect(texts[1]).toContain("invoice 16");
        expect(texts[1]).not.toContain("invoice 15");
        expect(texts[1]).toContain("invoice 17");
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "resolving a deferred ask does not suppress the next eligible ask",
    () =>
      Effect.gen(function* () {
        yield* startDigestClock;
        const org = uniqueId("org_inbox_dms_resolved_deferred_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const eligible = yield* asked(org, 43, "thread");
        const deferred = yield* asked(org, 44, "thread", -10_000);
        yield* pass;
        expect(yield* dmRows(org)).toEqual([
          sent(eligible, "digest"),
          held(deferred, "too_fresh", "digest"),
        ]);

        yield* markDone(org, deferred);
        yield* pass;
        expect(dmsTo(slackUserId)).toHaveLength(1);

        yield* TestClock.adjust("1 second");
        const later = yield* asked(org, 45, "thread");
        yield* pass;
        yield* pass;
        expect(yield* dmRows(org)).toEqual([
          sent(eligible, "digest"),
          held(deferred, "too_fresh", "digest"),
          sent(later, "digest"),
        ]);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(2);
        expect(texts[1]).toContain(`/inbox?open=${later}|`);
        expect(texts[1]).not.toContain(deferred);
        expect(texts[1]).not.toContain(eligible);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("a default person gets one digest of new asks", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_default_digest_");
      const slackUserId = yield* connect(org);
      yield* backdate(org);
      yield* asked(org, 30, "thread", TEN_MINUTES_AGO);
      const fresh = yield* asked(org, 31, "thread");
      yield* pass;
      yield* pass;
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect(yield* dmRows(org)).toEqual([sent(fresh, "digest")]);
    })
  );

  test.effect("routine items go out once a day in one digest", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_digest_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const first = yield* asked(org, 10, "thread");
      const second = yield* asked(org, 11, "review");
      yield* pass;
      const later = yield* asked(org, 12, "thread");
      yield* pass;

      const texts = dmsTo(slackUserId);
      expect(texts).toHaveLength(1);
      expect(texts[0]).toContain("Morning digest");
      expect(texts[0]).toContain("invoice 10");
      expect(texts[0]).toContain("invoice 11");
      expect(yield* dmRows(org)).toEqual([
        sent(first, "digest"),
        sent(second, "digest"),
        held(later, "awaiting_digest", "digest"),
      ]);
    })
  );
});

it.live(
  Layer.merge(
    layerWith(MIDNIGHT),
    judgeStores.pipe(Layer.provide(triggerLayer))
  )
)("inbox Slack push settlement", (test) => {
  test.effect("channel chatter does not hold a native-thread ask", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_thread_chatter_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const now = yield* Clock.currentTimeMillis;
      const thread = timestamp(now, -130);
      yield* slackPost(org, { user: "UMAYA", text: "Handoff", ts: thread });
      answerWith({ asksAction: 0.95, requestsWork: 0.1 });
      const request = yield* slackPost(org, {
        user: "UMAYA",
        text: "<@UCHARLIE> can you check the handoff?",
        ts: timestamp(now, -120),
        thread_ts: thread,
      });
      yield* judgeAll(org);
      const open = (yield* asksOf(org)).find(
        ({ last_event_id }) => last_event_id === request.id
      );
      if (open === undefined) {
        return yield* Effect.dieMessage("Expected a native-thread Inbox ask");
      }
      yield* slackPost(org, {
        user: "UCHARLIE",
        text: "Lunch is in the kitchen.",
        ts: timestamp(now, -90),
      });

      yield* pass;
      expect(yield* dmRows(org)).toEqual([sent(open.id)]);
      const texts = dmsTo(slackUserId);
      expect(texts).toHaveLength(1);
      expect(texts[0]).toContain(`/inbox?open=${open.id}|`);
    })
  );

  test.effect(
    "a native reply does not hold the other ask in the same channel",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_native_reply_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const now = yield* Clock.currentTimeMillis;
        const db = yield* LedgerDatabase;
        yield* setQuiet(db, org, OWNER, new Date(now + 3_600_000)).pipe(
          Effect.orDie
        );
        const thread = timestamp(now, -120);
        const replied = yield* askInSlack(org, "UCHARLIE", thread);
        const open = yield* askInSlack(org, "UCHARLIE", timestamp(now, -110));
        yield* slackPost(org, {
          user: "UCHARLIE",
          text: ACK,
          ts: timestamp(now, -90),
          thread_ts: thread,
        });

        yield* pass;
        expect(yield* dmRows(org)).toEqual([sent(open.ask, "digest")]);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`/inbox?open=${open.ask}|`);
        expect(texts[0]).not.toContain(replied.ask);
      })
  );

  test.effect(
    "a stalled reply holds just its mention without blocking the daily digest",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_ack_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const now = yield* Clock.currentTimeMillis;

        yield* Effect.gen(function* () {
          yield* TestClock.setTime(now);
          const replied = yield* askInSlack(
            org,
            "UCHARLIE",
            timestamp(now, -10)
          );
          const unanswered = yield* askInSlack(
            org,
            "UCHARLIE",
            timestamp(now, -9),
            "C2"
          );
          expect(yield* pass).toBe(0);
          expect(yield* dmRows(org)).toEqual(
            expect.arrayContaining([
              held(replied.ask, "too_fresh"),
              held(unanswered.ask, "too_fresh"),
            ])
          );

          answerWith({ answers: 0.95 });
          yield* slackPost(org, {
            user: "UCHARLIE",
            text: ACK,
            ts: timestamp(now, -5),
          });
          yield* TestClock.adjust("1 minute");

          const routine = yield* asked(org, 40, "thread");
          expect(yield* pass).toBe(2);
          const firstPass = yield* dmRows(org);
          expect(firstPass).toContainEqual(
            held(replied.ask, "awaiting_answer")
          );
          expect(firstPass).toContainEqual(sent(routine, "digest"));
          expect(firstPass).toContainEqual(sent(unanswered.ask));

          yield* deriveAsks(org);
          expect(yield* pass).toBe(0);
          expect(yield* dmRows(org)).toContainEqual(
            held(replied.ask, "awaiting_answer")
          );

          yield* judgeAll(org);
          expect(yield* pass).toBe(0);
          const texts = dmsTo(slackUserId);
          expect(texts).toHaveLength(2);
          expect(texts[0]).toContain(`/inbox?open=${unanswered.ask}|`);
          expect(texts[1]).toContain(`/inbox?open=${routine}|`);
          expect(texts.join("\n")).not.toContain(replied.ask);
          const outcomes = yield* dmRows(org);
          expect(outcomes).toContainEqual(sent(unanswered.ask));
          expect(outcomes).not.toContainEqual(sent(replied.ask));
        }).pipe(Effect.provide(TestContext.TestContext));
      })
  );

  test.effect(
    "a rejected answer releases the only digest item the same day",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_rejected_answer_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const now = yield* Clock.currentTimeMillis;
        const db = yield* LedgerDatabase;
        yield* setQuiet(db, org, OWNER, new Date(now + 3_600_000)).pipe(
          Effect.orDie
        );

        const { ask: pending } = yield* askInSlack(
          org,
          "UCHARLIE",
          timestamp(now, -120)
        );
        answerWith({ answers: 0.05 });
        yield* slackPost(org, {
          user: "UCHARLIE",
          text: "Lunch is in the kitchen.",
          ts: timestamp(now, -90),
        });
        expect(yield* pass).toBe(0);
        expect(yield* dmRows(org)).toEqual([held(pending, "awaiting_answer")]);

        yield* judgeAll(org);

        expect(yield* pass).toBe(1);
        expect(yield* pass).toBe(0);
        expect(yield* dmRows(org)).toEqual([sent(pending, "digest")]);
        expect(dmsTo(slackUserId)).toHaveLength(1);
      })
  );
});
