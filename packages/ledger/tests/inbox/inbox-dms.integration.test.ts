import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { InboxDms } from "../../src/inbox/inbox-dms";
import { InboxSettingsStore } from "../../src/inbox/inbox-settings";
import { InboxDmsLive } from "../../src/inbox/store/inbox-dms-live";
import { InboxSettingsStoreLive } from "../../src/inbox/store/inbox-settings-live";
import { setMuted, setQuiet } from "../../src/inbox/store/push-controls";
import { AskId, OrganizationId } from "../../src/schema/ids";
import type { AskReason } from "../../src/schema/inbox";
import { personOf } from "../../src/schema/person-of";
import { sentReport } from "../../src/sent/store/sent-report";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { Viewer } from "../../src/store/viewer";
import { AgentEcho, echo } from "../support/agent-echo";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { createdIds, execute, rows } from "../support/test-store";
import {
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "../triggers/trigger-support";
import { write } from "../work/work-support";
import { ask, CHARLIE, join, post } from "./inbox-support";

const layer = Layer.mergeAll(
  InboxDmsLive.pipe(Layer.provide(senderLayer), Layer.provide(AgentEcho)),
  InboxSettingsStoreLive.pipe(Layer.provide(JevMeterLive))
).pipe(Layer.provideMerge(triggerLayer));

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

const pass = Effect.flatMap(InboxDms, (dms) => dms.runOnce).pipe(Effect.orDie);

const tsOf = (n: number) => `${1_700_000_000 + n}.000100`;

const slackAsked = (org: string, n: number, at: string) =>
  Effect.map(
    post(org, `slack:C1/${n}.000`, undefined, {
      at,
      text: `@charlie can you check invoice ${n}?`,
      url: `https://slack.com/app_redirect?team=T1&channel=C1&message_ts=${tsOf(n)}`,
    }),
    (event) => ({ event, root: `slack:C1/${n}.000` })
  );

const reviewAsked = (org: string, n: number, at: string) =>
  Effect.map(
    write(
      org,
      `github:pr:${n}`,
      "github.pull_request.review_requested",
      { requestedReviewer: CHARLIE },
      "src_github",
      {
        at,
        text: `Review invoice ${n}`,
        url: `https://github.com/acme/app/pull/${n}`,
      }
    ),
    (written) => ({
      event: createdIds(written)[0] ?? "",
      root: `github:pr:${n}`,
    })
  );

const asked = (
  org: string,
  n: number,
  reason: AskReason = "review",
  offsetMs = TWO_MINUTES_AGO
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const at = new Date(now + offsetMs).toISOString();
    const { event, root } = yield* (
      reason === "review" ? reviewAsked : slackAsked
    )(org, n, at);
    const id = AskId.make(`ask_${String(n).padStart(26, "0")}`);
    yield* ask(org, { id, event, reason, root });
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
    sql`select ask_id, outcome, reason from ledger.inbox_dms where org_id = ${org} order by ask_id`
  );

const sent = (ask_id: string) => ({ ask_id, outcome: "sent", reason: null });

const held = (ask_id: string, reason: string) => ({
  ask_id,
  outcome: "held",
  reason,
});

it.live(layer)("inbox Slack pushes", (test) => {
  test.effect(
    "Slack already notified mentions and thread replies, so only other asks push",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_");
        const slackUserId = yield* connect(org);
        expect(yield* settings(org)).toMatchObject({
          slackDms: true,
          slackConnected: true,
        });

        yield* asked(org, 1, "review", TEN_MINUTES_AGO);
        expect(yield* pass).toBe(0);

        expect(yield* dmsOn(org, true)).toMatchObject({ slackDms: true });
        const review = yield* asked(org, 2);
        const mention = yield* asked(org, 3, "mention");
        const thread = yield* asked(org, 5, "thread");
        const fresh = yield* asked(org, 13, "review", 0);
        expect(yield* pass).toBe(1);
        expect(yield* pass).toBe(0);

        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(echo.turns.at(-1)).toContain("Needs you now");
        expect(echo.turns.at(-1)).toContain("github:pr:2");
        expect(echo.turns.at(-1)).not.toContain("invoice 3");
        expect(texts[0]).toContain("Needs you now");
        expect(texts[0]).toContain(`/inbox?open=${review}|`);
        expect(texts[0]).not.toContain(mention);
        expect(yield* dmRows(org)).toEqual([
          sent(review),
          held(mention, "slack_already_notified"),
          held(thread, "slack_already_notified"),
          held(fresh, "too_fresh"),
        ]);
        expect(
          yield* rows(
            sql`select person_id, reason, refs from ledger.bot_messages where org_id = ${org}`
          )
        ).toEqual([
          { person_id: OWNER, reason: "inbox.realtime", refs: [review] },
        ]);

        yield* dmsOn(org, false);
        yield* asked(org, 4);
        expect(yield* pass).toBe(0);
        expect(dmsTo(slackUserId)).toHaveLength(1);
      })
  );

  test.effect("a new item is DMed once and a previously held item never", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_thread_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const old = yield* asked(org, 51);
      yield* execute(sql`insert into ledger.inbox_dms
          (org_id, person_id, ask_id, outcome, reason, created_at, settled_at)
          values (${org}, ${OWNER}, ${old}, 'held', 'awaiting_digest', now(), now())`);
      const fresh = yield* asked(org, 50);
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);
      const texts = dmsTo(slackUserId);
      expect(texts).toHaveLength(1);
      expect(texts[0]).toContain(`/inbox?open=${fresh}|`);
      expect(texts[0]).not.toContain(old);
      expect(yield* dmRows(org)).toEqual([
        sent(fresh),
        held(old, "awaiting_digest"),
      ]);
    })
  );

  test.effect(
    "a muted thread gets no pushes and quiet time holds pushes until it ends",
    () =>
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
        const done = yield* asked(org, 8);
        const snoozed = yield* asked(org, 9);
        expect(yield* pass).toBe(0);
        expect(yield* pass).toBe(0);
        expect(yield* dmRows(org)).toEqual([
          held(muted, "muted"),
          held(quiet, "quiet"),
          held(done, "quiet"),
          held(snoozed, "quiet"),
        ]);

        yield* execute(sql`insert into ledger.inbox_marks
            (org_id, person_id, ask_id, done_seq, snoozed_until, updated_at)
          values (${org}, ${OWNER}, ${done}, 9223372036854775807, null, now()),
            (${org}, ${OWNER}, ${snoozed}, null, now() + interval '1 day', now())`);
        yield* setQuiet(db, org, OWNER, null).pipe(Effect.orDie);
        yield* setMuted(db, org, OWNER, [muted], false, new Date()).pipe(
          Effect.orDie
        );
        expect(yield* pass).toBe(1);
        expect(yield* pass).toBe(0);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`/inbox?open=${quiet}|`);
        expect(yield* dmRows(org)).toEqual([
          held(muted, "muted"),
          sent(quiet),
          held(done, "quiet"),
          held(snoozed, "quiet"),
        ]);
      })
  );

  test.effect(
    "your own PR is held as own work and someone else's review request is DMed",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_own_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const review = yield* asked(org, 30);
        const at = new Date(
          (yield* Clock.currentTimeMillis) + TWO_MINUTES_AGO
        ).toISOString();
        const { event, root } = yield* reviewAsked(org, 31, at);
        const own = AskId.make(`ask_${"31".padStart(26, "0")}`);
        yield* ask(org, {
          id: own,
          event,
          root,
          asker: CHARLIE,
          kind: "decide",
          reason: "pr",
        });
        expect(yield* pass).toBe(1);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`/inbox?open=${review}|`);
        expect(texts[0]).not.toContain(own);
        expect(yield* dmRows(org)).toEqual([
          sent(review),
          held(own, "own_work"),
        ]);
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
        yield* asked(org, 15, "review", 0);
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
          { person_id: OWNER, reason: "too_fresh", items: 1 },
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

it.live(layer)("inbox Slack pushes by default", (test) => {
  test.effect("a connected person gets pushes for new asks only", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_default_");
      const slackUserId = yield* connect(org);
      yield* backdate(org);
      yield* asked(org, 20, "review", TEN_MINUTES_AGO);
      const review = yield* asked(org, 21);
      const mention = yield* asked(org, 22, "mention");
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect(yield* dmRows(org)).toEqual([
        sent(review),
        held(mention, "slack_already_notified"),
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
      const older = yield* asked(org, 26, "review", -1_800_000);
      expect(yield* pass).toBe(1);
      expect(dmsTo(slackUserId)).toHaveLength(1);
      expect(yield* dmRows(org)).toEqual([sent(older)]);
    })
  );

  const passWhileDown = Effect.ensuring(
    Effect.zipRight(
      Effect.sync(() => {
        echo.down = true;
      }),
      pass
    ),
    Effect.sync(() => {
      echo.down = false;
    })
  );

  const retryRows = (org: string) =>
    rows(
      sql`select outcome, reason, attempts,
          round(extract(epoch from retry_at - settled_at) / 60)::int as retry_in_minutes
        from ledger.inbox_dms where org_id = ${org}`
    );

  const retryNow = (org: string) =>
    execute(sql`update ledger.inbox_dms set retry_at = now() - interval '1 second'
      where org_id = ${org} and retry_at is not null`);

  test.effect(
    "a failed push is retried once its backoff passes and sent once",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_down_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        const review = yield* asked(org, 14);
        expect(yield* passWhileDown).toBe(1);
        expect(dmsTo(slackUserId)).toHaveLength(0);
        expect(yield* retryRows(org)).toEqual([
          {
            outcome: "not_sent",
            reason: "agent_unavailable",
            attempts: 1,
            retry_in_minutes: 1,
          },
        ]);

        expect(yield* pass).toBe(0);
        yield* retryNow(org);
        expect(yield* pass).toBe(1);
        expect(yield* pass).toBe(0);
        const texts = dmsTo(slackUserId);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`/inbox?open=${review}|`);
        expect(yield* retryRows(org)).toEqual([
          {
            outcome: "sent",
            reason: null,
            attempts: 2,
            retry_in_minutes: null,
          },
        ]);
      })
  );

  test.effect(
    "a push that keeps failing stops after its last retry and says why",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_inbox_dms_gone_");
        const slackUserId = yield* connect(org);
        yield* dmsOn(org, true);
        yield* asked(org, 15);
        expect(yield* passWhileDown).toBe(1);
        expect(yield* retryRows(org)).toMatchObject([
          { attempts: 1, retry_in_minutes: 1 },
        ]);
        yield* retryNow(org);
        expect(yield* passWhileDown).toBe(1);
        expect(yield* retryRows(org)).toMatchObject([
          { attempts: 2, retry_in_minutes: 5 },
        ]);
        yield* retryNow(org);
        expect(yield* passWhileDown).toBe(1);
        expect(yield* retryRows(org)).toMatchObject([
          { attempts: 3, retry_in_minutes: 30 },
        ]);
        yield* retryNow(org);
        expect(yield* passWhileDown).toBe(1);
        expect(yield* passWhileDown).toBe(0);
        expect(dmsTo(slackUserId)).toHaveLength(0);
        expect(yield* retryRows(org)).toEqual([
          {
            outcome: "not_sent",
            reason: "agent_unavailable",
            attempts: 4,
            retry_in_minutes: null,
          },
        ]);
      })
  );

  test.effect("a push that may have been sent is never retried", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_unknown_");
      yield* connect(org);
      yield* dmsOn(org, true);
      const review = yield* asked(org, 16);
      yield* execute(sql`insert into ledger.inbox_dms
          (org_id, person_id, ask_id, outcome, reason, created_at, settled_at)
          values (${org}, ${OWNER}, ${review}, 'unknown', 'slack_unreachable', now(), now())`);
      expect(yield* pass).toBe(0);
      expect(yield* retryRows(org)).toEqual([
        {
          outcome: "unknown",
          reason: "slack_unreachable",
          attempts: 1,
          retry_in_minutes: null,
        },
      ]);
    })
  );

  test.effect("a pending answer judgement holds an ask until it settles", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_judging_");
      const slackUserId = yield* connect(org);
      yield* dmsOn(org, true);
      const pending = yield* asked(org, 30);
      yield* execute(sql`insert into ledger.ask_jobs
        (org_id, event_id, questions, subject_ask_id, subject_event_id, due_at, state)
        select org_id, 'evt_reply', array['answers'], id, last_event_id, now(), 'pending'
        from ledger.asks where org_id = ${org} and id = ${pending}`);
      expect(yield* pass).toBe(0);
      expect(yield* dmRows(org)).toEqual([held(pending, "awaiting_answer")]);

      yield* execute(
        sql`update ledger.ask_jobs set state = 'done' where org_id = ${org}`
      );
      expect(yield* pass).toBe(1);
      expect(yield* dmRows(org)).toEqual([sent(pending)]);
      expect(dmsTo(slackUserId)).toHaveLength(1);
    })
  );
});
