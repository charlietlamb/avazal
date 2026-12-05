import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either } from "effect";
import { SlackDoor } from "../../src/sources/slack/door/slack-door";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { DailyCheck } from "../../src/sources/slack/targets/daily-check";
import { SlackTargets } from "../../src/sources/slack/targets/slack-targets";
import { nowMillis } from "../support/test-intake";
import {
  actors,
  channelRow,
  chooseChannel,
  deliver,
  eventRows,
  fake,
  installWorkspace,
  message,
  RUN,
  signedSlack,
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

const interaction = (body: object, at: number) =>
  Effect.flatMap(SlackDoor, (door) =>
    door.interactions(
      signedSlack(`payload=${encodeURIComponent(JSON.stringify(body))}`, at)
    )
  );

it.live(slackLayer)("slack channel choice", (test) => {
  test.effect(
    "Choosing a channel joins it, posts one notice, appends avazal.source.target_added and starts its backfill batch",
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
        const notices = fake.calls.filter(
          (call) => call.method === "chat.postMessage"
        );
        expect(notices.map((call) => call.params.get("text"))).toEqual([
          "Recording this channel to Avazal, turned on by @ada",
        ]);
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
    "Deselecting stops intake at once, posts the stop notice and appends avazal.source.target_removed",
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
        expect(
          fake.calls
            .filter((call) => call.method === "chat.postMessage")
            .map((call) => call.params.get("text"))
        ).toEqual([
          "Recording this channel to Avazal, turned on by @ada",
          "Recording stopped",
        ]);
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "avazal.source.target_added",
          "avazal.source.target_removed",
        ]);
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

  test.effect("A member can choose only when the org allows members", () =>
    Effect.gen(function* () {
      const { org, workspace, targets } = yield* setup("role");
      publicChannel("CCH3");
      const choice = { channel: "CCH3", backfillDays: 0 };
      const refused = yield* Effect.either(
        targets.choose(org, workspace.sourceId, MEMBER, choice)
      );
      const memberSetting = yield* Effect.either(
        targets.setMembersMayChoose(org, workspace.sourceId, MEMBER, true)
      );
      yield* targets.setMembersMayChoose(org, workspace.sourceId, ADMIN, true);
      const allowed = yield* Effect.either(
        targets.choose(org, workspace.sourceId, MEMBER, choice)
      );
      expect(
        [refused, memberSetting].map((result) =>
          Either.isLeft(result) ? result.left._tag : "ok"
        )
      ).toEqual(["ChooseForbidden", "ChooseForbidden"]);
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
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CLIST1",
          backfillDays: 0,
        });
        const listed = yield* targets.list(org, workspace.sourceId, undefined);
        expect(listed.items.map((item) => [item.id, item.state])).toEqual([
          ["CLIST1", "recording"],
          ["CLIST2", undefined],
        ]);
        expect(listed.estimates[7]).toEqual({
          historyCalls: 140,
          repliesCalls: 280,
          minutes: 280,
        });
      })
  );

  test.effect(
    "The Home tab publishes the recorded channels, read-only for a user who may not choose, and is republished after a change",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("home");
        publicChannel("CHOME", "home-chan");
        const at = yield* nowMillis;
        const open = (user: string) =>
          deliver(
            workspace,
            { type: "app_home_opened", user, tab: "home" },
            { nowMillis: at }
          );
        yield* open("UADMIN");
        yield* open("USTRANGER");
        const views = fake.calls.filter(
          (call) => call.method === "views.publish"
        );
        const text = (index: number) => JSON.stringify(views[index]?.json);
        expect(views).toHaveLength(2);
        expect(text(0)).toContain("Choose channels");
        expect(text(1)).toContain("read-only");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CHOME",
          backfillDays: 0,
        });
        const republished = fake.calls.filter(
          (call) => call.method === "views.publish"
        );
        expect(republished.length).toBe(4);
        expect(JSON.stringify(republished[2]?.json)).toContain("#home-chan");
      })
  );

  test.effect(
    "The Choose channels button opens a multi_conversations_select modal and its submission chooses and deselects",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("modal");
        publicChannel("CMOD1");
        publicChannel("CMOD2");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CMOD1",
          backfillDays: 0,
        });
        const at = yield* nowMillis;
        const common = {
          api_app_id: workspace.appId,
          team: { id: workspace.teamId },
          user: { id: "UADMIN" },
        };
        yield* interaction(
          {
            type: "block_actions",
            ...common,
            trigger_id: "trig",
            actions: [{ action_id: "choose_channels" }],
          },
          at
        );
        const opened = fake.calls.find((call) => call.method === "views.open");
        expect(JSON.stringify(opened?.json)).toContain(
          "multi_conversations_select"
        );
        expect(JSON.stringify(opened?.json)).toContain("CMOD1");
        yield* interaction(
          {
            type: "view_submission",
            ...common,
            view: {
              callback_id: "choose_channels",
              state: {
                values: {
                  channels: { selected: { selected_conversations: ["CMOD2"] } },
                },
              },
            },
          },
          at
        );
        expect(yield* channelRow(org, "CMOD1")).toMatchObject({
          state: "stopped",
        });
        expect(yield* channelRow(org, "CMOD2")).toMatchObject({
          state: "recording",
        });
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "avazal.source.target_added",
          "avazal.source.target_added",
          "avazal.source.target_removed",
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
    "A Slack user with no ledger actor gets a read-only modal and cannot change channels",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("homeblocked");
        publicChannel("CBLK1");
        publicChannel("CBLK2");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBLK1",
          backfillDays: 0,
        });
        const at = yield* nowMillis;
        const common = {
          api_app_id: workspace.appId,
          team: { id: workspace.teamId },
          user: { id: "USTRANGER" },
        };
        yield* interaction(
          {
            type: "block_actions",
            ...common,
            trigger_id: "trig",
            actions: [{ action_id: "choose_channels" }],
          },
          at
        );
        const opened = fake.calls.find((call) => call.method === "views.open");
        expect(JSON.stringify(opened?.json)).toContain("can't be changed");
        expect(JSON.stringify(opened?.json)).not.toContain(
          "multi_conversations_select"
        );
        yield* interaction(
          {
            type: "view_submission",
            ...common,
            view: {
              callback_id: "choose_channels",
              state: {
                values: {
                  channels: { selected: { selected_conversations: ["CBLK2"] } },
                },
              },
            },
          },
          at
        );
        expect(yield* channelRow(org, "CBLK1")).toMatchObject({
          state: "recording",
        });
        expect(yield* channelRow(org, "CBLK2")).toBeUndefined();
      })
  );

  test.effect(
    "The daily conversations.info check shreds a private or unanswered channel, pauses a shared one and stamps a public one",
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
