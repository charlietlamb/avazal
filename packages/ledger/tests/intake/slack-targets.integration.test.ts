import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either } from "effect";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { DailyCheck } from "../../src/sources/slack/targets/daily-check";
import { SlackTargets } from "../../src/sources/slack/targets/slack-targets";
import type { Reply } from "../support/slack-fake";
import { nowMillis } from "../support/test-intake";
import {
  actors,
  bodyOf,
  channelRow,
  chooseChannel,
  deliver,
  eventRows,
  fake,
  installWorkspace,
  message,
  RUN,
  slackLayer,
  slackTs,
} from "../support/test-slack";
import { execute, rows } from "../support/test-store";

const ADMIN = { label: "@ada", role: "admin", userId: "usr_admin" } as const;
const MEMBER = { label: "@max", role: "member", userId: "usr_member" } as const;

const publicChannel = (id: string, name = "general") =>
  fake.channels.set(id, {
    id,
    name,
    topic: "",
    isPrivate: false,
    isShared: false,
  });

const setup = (name: string) =>
  Effect.gen(function* () {
    fake.calls.length = 0;
    actors.set("UADMIN", ADMIN);
    actors.set("UMEMBER", MEMBER);
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    return { org, workspace, targets: yield* SlackTargets };
  });

const methods = () => fake.calls.map((call) => call.method);

it.live(slackLayer)("slack channel choice", (test) => {
  test.effect(
    "Choosing a channel joins it silently, appends avazal.source.target_added and starts its backfill batch",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("choose");
        publicChannel("CCH1", "checkout");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CCH1",
          backfillDays: 7,
        });
        expect(
          methods().filter((m) => m === "conversations.join")
        ).toHaveLength(1);
        expect(methods()).not.toContain("chat.postMessage");
        expect(
          (yield* eventRows(org)).map(({ type, subject, actor }) => [
            type,
            subject,
            actor,
          ])
        ).toEqual([
          [
            "avazal.source.target_added",
            `source:${workspace.sourceId}`,
            "avazal:user:usr_admin",
          ],
        ]);
        expect(yield* channelRow(org, "CCH1")).toMatchObject({
          state: "recording",
        });
        expect(
          yield* rows<{ state: string; depth_days: number }>(
            sql`select state, depth_days from ledger.slack_backfills where org_id = ${org}`
          )
        ).toEqual([{ state: "running", depth_days: 7 }]);
        const at = yield* nowMillis;
        const live = yield* deliver(
          workspace,
          message("CCH1", slackTs(at, 1), "hi"),
          {
            nowMillis: at,
          }
        );
        expect(live).toEqual({ _tag: "ack", outcome: "accepted" });
      })
  );

  test.effect(
    "Deselecting stops intake at once without posting and appends avazal.source.target_removed",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("deselect");
        publicChannel("CCH2");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CCH2",
          backfillDays: 0,
        });
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CCH2");
        const at = yield* nowMillis;
        const after = yield* deliver(
          workspace,
          message("CCH2", slackTs(at, 1), "late"),
          {
            nowMillis: at,
          }
        );
        expect(after).toEqual({ _tag: "ack", outcome: "dropped" });
        expect(methods()).not.toContain("chat.postMessage");
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "avazal.source.target_added",
          "avazal.source.target_removed",
        ]);
        expect(yield* bodyOf(org, "CCH2:removed:%")).toMatchObject({
          title: "Slack channel #general stopped",
          data: { target: "CCH2", name: "general" },
        });
        expect(yield* channelRow(org, "CCH2")).toMatchObject({
          state: "stopped",
        });
        expect(
          yield* rows<{ state: string }>(
            sql`select state from ledger.slack_backfills where org_id = ${org}`
          )
        ).toEqual([]);
      })
  );

  test.effect("Only admins choose channels", () =>
    Effect.gen(function* () {
      const { org, workspace, targets } = yield* setup("role");
      publicChannel("CCH3");
      const choice = { channel: "CCH3", backfillDays: 0 };
      const refused = yield* Effect.either(
        targets.choose(org, workspace.sourceId, MEMBER, choice)
      );
      const allowed = yield* Effect.either(
        targets.choose(org, workspace.sourceId, ADMIN, choice)
      );
      expect(Either.isLeft(refused) ? refused.left._tag : "ok").toBe(
        "ChooseForbidden"
      );
      expect(Either.isRight(allowed)).toBe(true);
    })
  );

  test.effect("Private, archived and shared channels cannot be chosen", () =>
    Effect.gen(function* () {
      const { org, workspace, targets } = yield* setup("refuse");
      fake.channels.set("CPRIVATE", {
        id: "CPRIVATE",
        name: "secret",
        topic: "",
        isPrivate: true,
        isShared: false,
      });
      const refused = yield* Effect.either(
        targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CPRIVATE",
          backfillDays: 0,
        })
      );
      expect(Either.isLeft(refused) && refused.left._tag).toBe("NotChoosable");
      expect(methods()).not.toContain("conversations.join");
    })
  );

  test.effect(
    "The channel list shows every public channel with its state and a backfill estimate from the install's tier",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("list");
        fake.channels.clear();
        publicChannel("CLIST1", "one");
        publicChannel("CLIST2", "two");
        fake.channels.set("CLIST3", {
          id: "CLIST3",
          name: "partners",
          topic: "",
          isPrivate: false,
          isShared: true,
        });
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CLIST1",
          backfillDays: 0,
        });
        const listed = yield* targets.list(org, workspace.sourceId, undefined);
        expect(
          listed.items.map((item) => [item.id, item.state, item.shared])
        ).toEqual([
          ["CLIST1", "recording", false],
          ["CLIST2", undefined, false],
          ["CLIST3", undefined, true],
        ]);
        expect(listed.estimates[7]).toEqual({
          historyCalls: 140,
          repliesCalls: 280,
          minutes: 280,
        });
      })
  );

  test.effect(
    "Saving a channel set records the new ones and stops the rest",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("save");
        fake.channels.clear();
        publicChannel("CSAVE1", "one");
        publicChannel("CSAVE2", "two");
        publicChannel("CSAVE3", "three");
        yield* targets.save(org, workspace.sourceId, ADMIN, [
          "CSAVE1",
          "CSAVE2",
        ]);
        yield* targets.save(org, workspace.sourceId, ADMIN, [
          "CSAVE2",
          "CSAVE3",
        ]);
        const listed = yield* targets.list(org, workspace.sourceId, undefined);
        expect(listed.items.map((item) => [item.id, item.state])).toEqual([
          ["CSAVE1", "stopped"],
          ["CSAVE2", "recording"],
          ["CSAVE3", "recording"],
        ]);
      })
  );

  test.effect("Choosing a recording channel again changes nothing", () =>
    Effect.gen(function* () {
      const { org, workspace, targets } = yield* setup("rechoose");
      publicChannel("CTWICE");
      const choose = targets.choose(org, workspace.sourceId, ADMIN, {
        channel: "CTWICE",
        backfillDays: 7,
      });
      const snapshot = rows<{
        generation: number;
        backfill_batch_id: string | null;
      }>(
        sql`select generation, backfill_batch_id from ledger.source_targets where org_id = ${org} and target = 'CTWICE'`
      );
      yield* choose;
      const first = yield* snapshot;
      yield* choose;
      expect(first[0]?.backfill_batch_id).not.toBeNull();
      expect(yield* snapshot).toEqual(first);
      expect(
        (yield* eventRows(org)).filter(
          (row) => row.type === "avazal.source.target_added"
        )
      ).toHaveLength(1);
    })
  );

  test.effect(
    "The daily conversations.info check shreds a private or not-found channel, pauses a shared one and stamps a public one",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("daily");
        const check = yield* DailyCheck;
        const wipe = yield* WipeJobs;
        for (const id of ["CD_PUB", "CD_PRIV", "CD_SHARED", "CD_GONE"]) {
          publicChannel(id);
          yield* targets.choose(org, workspace.sourceId, ADMIN, {
            channel: id,
            backfillDays: 0,
          });
        }
        fake.channels.set("CD_PRIV", {
          id: "CD_PRIV",
          name: "p",
          topic: "",
          isPrivate: true,
          isShared: false,
        });
        fake.channels.set("CD_SHARED", {
          id: "CD_SHARED",
          name: "s",
          topic: "",
          isPrivate: false,
          isShared: true,
        });
        fake.channels.delete("CD_GONE");
        yield* check.runOnce;
        yield* wipe.runOnce;
        const states = yield* Effect.forEach(
          ["CD_PUB", "CD_PRIV", "CD_SHARED", "CD_GONE"],
          (id) => channelRow(org, id)
        );
        expect(states.map((row) => [row?.state, row?.pause_reason])).toEqual([
          ["recording", null],
          ["stopped", "shredded"],
          ["paused", "shared"],
          ["stopped", "shredded"],
        ]);
        expect(
          yield* rows<{ stamped: boolean }>(
            sql`select checked_at is not null as stamped from ledger.slack_channels where org_id = ${org} and channel_id = 'CD_PUB'`
          )
        ).toEqual([{ stamped: true }]);
        expect(yield* check.runOnce).toBe(0);
      })
  );

  test.effect(
    "The daily check never shreds on a transient conversations.info failure and retries it on the next sweep",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("dailytransient");
        const check = yield* DailyCheck;
        const wipe = yield* WipeJobs;
        const replies: Record<string, Reply> = {
          CT_RATE: {
            status: 429,
            headers: { "retry-after": "0.001" },
            body: { ok: false, error: "ratelimited" },
          },
          CT_DOWN: { status: 502, body: {} },
          CT_INTERNAL: { body: { ok: false, error: "internal_error" } },
          CT_FATAL: { body: { ok: false, error: "fatal_error" } },
          CT_UNAVAILABLE: { body: { ok: false, error: "service_unavailable" } },
          CT_NOPERM: { body: { ok: false, error: "no_permission" } },
          CT_NOTIN: { body: { ok: false, error: "not_in_channel" } },
          CT_SCOPE: { body: { ok: false, error: "missing_scope" } },
        };
        const ids = Object.keys(replies);
        for (const id of ids) {
          publicChannel(id);
          yield* targets.choose(org, workspace.sourceId, ADMIN, {
            channel: id,
            backfillDays: 0,
          });
        }
        fake.handlers.set(
          "conversations.info",
          (call) => replies[call.params.get("channel") ?? ""] ?? { body: {} }
        );
        const sweep = Effect.zipRight(check.runOnce, wipe.runOnce);
        yield* sweep.pipe(
          Effect.ensuring(Effect.sync(() => fake.handlers.clear()))
        );
        const states = yield* Effect.forEach(ids, (id) => channelRow(org, id));
        expect(states.map((row) => [row?.state, row?.pause_reason])).toEqual([
          ...ids.slice(0, -1).map(() => ["recording", null]),
          ["stopped", "shredded"],
        ]);
        expect(yield* check.runOnce).toBe(ids.length - 1);
        expect(yield* check.runOnce).toBe(0);
      })
  );

  test.effect(
    "A revoked token in the daily check disables the install and shreds nothing",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("dailyrevoked");
        const check = yield* DailyCheck;
        publicChannel("CR_PUB");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CR_PUB",
          backfillDays: 0,
        });
        fake.handlers.set("conversations.info", () => ({
          body: { ok: false, error: "token_revoked" },
        }));
        yield* check.runOnce.pipe(
          Effect.ensuring(Effect.sync(() => fake.handlers.clear()))
        );
        expect(yield* channelRow(org, "CR_PUB")).toMatchObject({
          state: "recording",
        });
        expect(
          yield* rows<{ enabled: boolean }>(
            sql`select enabled from ledger.sources where org_id = ${org} and id = ${workspace.sourceId}`
          )
        ).toEqual([{ enabled: false }]);
      })
  );

  test.effect(
    "Shared channels that fill a whole daily batch do not starve the checks behind them",
    () =>
      Effect.gen(function* () {
        const { org, workspace } = yield* setup("dailyshared");
        const check = yield* DailyCheck;
        const shared = Array.from({ length: 51 }, (_, index) => `CS_${index}`);
        for (const id of shared) {
          fake.channels.set(id, {
            id,
            name: id,
            topic: "",
            isPrivate: false,
            isShared: true,
          });
          yield* chooseChannel(workspace, id);
        }
        publicChannel("CS_PUB");
        yield* chooseChannel(workspace, "CS_PUB");
        yield* execute(
          sql`update ledger.slack_channels set checked_at = now() - interval '3 days' where org_id = ${org} and channel_id like 'CS\\_%' and channel_id <> 'CS_PUB'`
        );
        yield* execute(
          sql`update ledger.slack_channels set checked_at = now() - interval '2 days' where org_id = ${org} and channel_id = 'CS_PUB'`
        );
        yield* Effect.repeatN(check.runOnce, 4);
        expect(
          yield* rows<{ fresh: boolean }>(
            sql`select checked_at > now() - interval '1 day' as fresh from ledger.slack_channels where org_id = ${org} and channel_id = 'CS_PUB'`
          )
        ).toEqual([{ fresh: true }]);
      })
  );

  test.effect(
    "A re-chosen channel starts a new generation and never reopens shredded data",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("regen");
        publicChannel("CREGEN");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CREGEN",
          backfillDays: 0,
        });
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CREGEN");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CREGEN",
          backfillDays: 0,
        });
        const row = yield* channelRow(org, "CREGEN");
        expect(row?.generation).toBe(3);
      })
  );
});
