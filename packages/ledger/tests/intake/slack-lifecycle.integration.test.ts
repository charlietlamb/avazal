import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Duration, Effect, Redacted, TestClock, TestContext } from "effect";
import { UninstallSweep } from "../../src/sources/slack/lifecycle/uninstall-sweep";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { SlackInstalls } from "../../src/sources/slack/store/slack-installs";
import { SlackPurgeStore } from "../../src/sources/slack/store/slack-purge-store";
import { nowMillis } from "../support/test-intake";
import {
  channelRow,
  chooseChannel,
  deliver,
  deliveryRows,
  drain,
  eventRows,
  fake,
  installWorkspace,
  message,
  RUN,
  readableCount,
  slackLayer,
  slackTs,
  type Workspace,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const setup = (name: string, channel: string) =>
  Effect.gen(function* () {
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, channel);
    return { org, workspace, at: yield* nowMillis };
  });

const post = (workspace: Workspace, at: number, event: object) =>
  deliver(workspace, event, { nowMillis: at }).pipe(Effect.zipLeft(drain));

const wipe = Effect.flatMap(WipeJobs, (jobs) => jobs.runOnce);

const addChannel = (
  channel: string,
  fields: { isPrivate?: boolean; isShared?: boolean } = {}
) =>
  fake.channels.set(channel, {
    id: channel,
    name: "general",
    topic: "",
    isPrivate: fields.isPrivate ?? false,
    isShared: fields.isShared ?? false,
  });

it.live(slackLayer)("slack channel lifecycle", (test) => {
  test.effect(
    "The bot removed from a chosen channel shows removed and is not rejoined, and re-adding it resumes",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("left", "CLEFT");
        yield* post(workspace, at, message("CLEFT", slackTs(at, 1), "before"));
        yield* deliver(
          workspace,
          { type: "channel_left", channel: "CLEFT" },
          { nowMillis: at }
        );
        const dropped = yield* deliver(
          workspace,
          message("CLEFT", slackTs(at, 2), "after"),
          { nowMillis: at }
        );
        expect(dropped).toEqual({ _tag: "ack", outcome: "dropped" });
        expect(yield* channelRow(org, "CLEFT")).toMatchObject({
          state: "removed",
          pause_reason: "bot_removed",
        });
        expect(
          fake.calls.filter(
            (call) =>
              call.method === "conversations.join" &&
              call.params.get("channel") === "CLEFT"
          )
        ).toEqual([]);
        yield* deliver(
          workspace,
          {
            type: "member_joined_channel",
            user: workspace.botUserId,
            channel: "CLEFT",
            channel_type: "C",
          },
          { nowMillis: at }
        );
        expect(yield* channelRow(org, "CLEFT")).toMatchObject({
          state: "recording",
        });
        expect((yield* eventRows(org)).length).toBe(1);
      })
  );

  test.effect(
    "A channel made private by the message subtype stops recording and its scope is shredded",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("private", "CPRIV");
        addChannel("CPRIV", { isPrivate: true });
        yield* post(workspace, at, message("CPRIV", slackTs(at, 1), "secret"));
        expect(yield* readableCount(org)).toBe(1);
        yield* deliver(
          workspace,
          {
            type: "message",
            subtype: "channel_convert_to_private",
            channel: "CPRIV",
            channel_type: "group",
            ts: slackTs(at, 2),
            event_ts: slackTs(at, 2),
          },
          { nowMillis: at }
        );
        yield* wipe;
        expect(yield* channelRow(org, "CPRIV")).toMatchObject({
          state: "stopped",
          pause_reason: "shredded",
        });
        expect(yield* readableCount(org)).toBe(0);
        const dropped = yield* deliver(
          workspace,
          message("CPRIV", slackTs(at, 3), "later"),
          { nowMillis: at }
        );
        expect(dropped).toEqual({ _tag: "ack", outcome: "dropped" });
      })
  );

  test.effect(
    "A channel_deleted shreds the channel, and a member_joined_channel on a new id records nothing",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("deleted", "CDELD");
        yield* post(workspace, at, message("CDELD", slackTs(at, 1), "gone"));
        yield* deliver(
          workspace,
          { type: "channel_deleted", channel: "CDELD" },
          { nowMillis: at }
        );
        const joined = yield* deliver(
          workspace,
          {
            type: "member_joined_channel",
            user: workspace.botUserId,
            channel: "CNEWID",
            channel_type: "C",
          },
          { nowMillis: at }
        );
        yield* wipe;
        expect(joined).toEqual({ _tag: "ack", outcome: "dropped" });
        expect(yield* readableCount(org)).toBe(0);
        expect(yield* channelRow(org, "CDELD")).toMatchObject({
          state: "stopped",
        });
      })
  );

  test.effect(
    "An event whose channel_type is not channel pauses it, and a conversations.info that still answers public keeps the data",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("type", "CTYPE");
        addChannel("CTYPE");
        yield* post(workspace, at, message("CTYPE", slackTs(at, 1), "kept"));
        yield* deliver(
          workspace,
          message("CTYPE", slackTs(at, 2), "odd", { channel_type: "group" }),
          { nowMillis: at }
        );
        yield* wipe;
        expect(yield* channelRow(org, "CTYPE")).toMatchObject({
          state: "removed",
          pause_reason: "access_lost",
        });
        expect(yield* readableCount(org)).toBe(1);
      })
  );

  test.effect(
    "Any access error on a chosen channel pauses it, a transient conversations.info failure keeps it paused, and a private answer shreds it",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("access", "CACC");
        addChannel("CACC");
        yield* post(workspace, at, message("CACC", slackTs(at, 1), "kept"));
        const accessLost = (index: number) =>
          deliver(
            workspace,
            message("CACC", slackTs(at, index), "lost", {
              channel_type: "group",
            }),
            { nowMillis: at }
          ).pipe(Effect.zipRight(wipe));
        fake.handlers.set("conversations.info", () => ({
          body: { ok: false, error: "internal_error" },
        }));
        yield* accessLost(2).pipe(
          Effect.ensuring(Effect.sync(() => fake.handlers.clear()))
        );
        expect(yield* channelRow(org, "CACC")).toMatchObject({
          state: "paused",
          pause_reason: "access_lost",
        });
        expect(yield* readableCount(org)).toBe(1);
        addChannel("CACC", { isPrivate: true });
        yield* accessLost(3);
        expect(yield* channelRow(org, "CACC")).toMatchObject({
          state: "stopped",
          pause_reason: "shredded",
        });
        expect(yield* readableCount(org)).toBe(0);
      })
  );

  test.effect(
    "A shared channel is paused, new messages are dropped, and what was recorded stays",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("shared", "CSHARE");
        yield* post(workspace, at, message("CSHARE", slackTs(at, 1), "before"));
        yield* deliver(
          workspace,
          {
            type: "channel_shared",
            channel: "CSHARE",
            connected_team_id: "TOTHER",
          },
          { nowMillis: at }
        );
        const dropped = yield* deliver(
          workspace,
          message("CSHARE", slackTs(at, 2), "after"),
          { nowMillis: at }
        );
        const flagged = yield* setup("flagged", "CFLAG");
        const viaFlag = yield* deliver(
          flagged.workspace,
          message("CFLAG", slackTs(at, 3), "connect", {
            is_ext_shared_channel: true,
          }),
          { nowMillis: at }
        );
        expect([dropped, viaFlag]).toEqual([
          { _tag: "ack", outcome: "dropped" },
          { _tag: "ack", outcome: "handled" },
        ]);
        expect(yield* channelRow(org, "CSHARE")).toMatchObject({
          state: "paused",
          pause_reason: "shared",
        });
        expect(yield* channelRow(flagged.org, "CFLAG")).toMatchObject({
          state: "paused",
          pause_reason: "shared",
        });
        expect(yield* readableCount(org)).toBe(1);
        yield* deliver(
          workspace,
          { type: "channel_unshared", channel: "CSHARE" },
          { nowMillis: at }
        );
        expect(yield* channelRow(org, "CSHARE")).toMatchObject({
          state: "paused",
          pause_reason: "unshared",
        });
      })
  );

  test.effect(
    "Uninstall stops intake at once and deletes the token, shredding follows after 30 days, and a reinstall cancels it",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.now());
        const sweep = yield* UninstallSweep;
        const installs = yield* SlackInstalls;
        const { org, workspace } = yield* setup("uninstall", "CUN");
        const kept = yield* setup("uninstall_kept", "CUN2");
        yield* TestClock.adjust("1 minute");
        const at = yield* nowMillis;
        yield* post(workspace, at, message("CUN", slackTs(at, 1), "recorded"));
        yield* post(
          kept.workspace,
          at,
          message("CUN2", slackTs(at, 1), "recorded")
        );
        yield* deliver(workspace, message("CUN", slackTs(at, 2), "in flight"), {
          nowMillis: at,
        });
        yield* deliver(
          workspace,
          { type: "app_uninstalled" },
          { nowMillis: at }
        );
        yield* deliver(
          kept.workspace,
          {
            type: "tokens_revoked",
            tokens: { bot: [kept.workspace.botUserId], oauth: [] },
          },
          { nowMillis: at }
        );
        const dropped = yield* deliver(
          workspace,
          message("CUN", slackTs(at, 3), "after"),
          { nowMillis: at }
        );
        expect(dropped).toEqual({ _tag: "ack", outcome: "dropped" });
        expect((yield* installs.token(org, workspace.sourceId))._tag).toBe(
          "None"
        );
        expect((yield* deliveryRows(org)).map((row) => row.reason)).toEqual([
          null,
          "source_disabled",
        ]);

        yield* TestClock.adjust("29 days");
        expect(yield* sweep.runOnce).toBe(0);
        const reinstalled = yield* installWorkspace(kept.org, {
          teamId: kept.workspace.teamId,
        });
        expect(reinstalled.sourceId).toBe(kept.workspace.sourceId);
        yield* TestClock.adjust("2 days");
        expect(yield* sweep.runOnce).toBe(1);
        yield* wipe;
        expect(yield* readableCount(org)).toBe(0);
        expect(yield* readableCount(kept.org)).toBe(1);
        expect(
          yield* rows<{ scope: string }>(
            sql`select scope from ledger.erasures where org_id = ${org}`
          )
        ).toEqual([{ scope: "source" }]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "An uninstall sweep selected before a reinstall erases nothing",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.now());
        const installs = yield* SlackInstalls;
        const purge = yield* SlackPurgeStore;
        const { org, workspace } = yield* setup("sweepfence", "CFENCE");
        yield* TestClock.adjust("1 minute");
        const at = yield* nowMillis;
        yield* post(workspace, at, message("CFENCE", slackTs(at, 1), "kept"));
        yield* deliver(
          workspace,
          { type: "app_uninstalled" },
          { nowMillis: at }
        );
        yield* TestClock.adjust("31 days");
        const due = yield* installs.dueShreds(Duration.days(30));
        const selected = due.find(({ orgId }) => orgId === org);
        expect(selected?.sourceId).toBe(workspace.sourceId);

        yield* installWorkspace(org, { teamId: workspace.teamId });
        const erased = yield* purge.eraseUninstalled(
          org,
          workspace.sourceId,
          selected?.disabledAt ?? new Date(0)
        );
        yield* wipe;

        expect(erased).toBe(false);
        expect(yield* readableCount(org)).toBe(1);
        expect(
          yield* rows(sql`select 1 from ledger.erasures where org_id = ${org}`)
        ).toEqual([]);
        expect(
          yield* rows<{ disabled_at: Date | null }>(
            sql`select disabled_at from ledger.slack_installs where org_id = ${org}`
          )
        ).toEqual([{ disabled_at: null }]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A reinstall after the day-30 erasure starts a fresh source, and the wipe still shreds the old data",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.now());
        const installs = yield* SlackInstalls;
        const purge = yield* SlackPurgeStore;
        const { org, workspace } = yield* setup("wipefence", "CWIPE");
        yield* TestClock.adjust("1 minute");
        const at = yield* nowMillis;
        yield* post(workspace, at, message("CWIPE", slackTs(at, 1), "old"));
        yield* deliver(
          workspace,
          { type: "app_uninstalled" },
          { nowMillis: at }
        );
        yield* TestClock.adjust("31 days");
        const due = yield* installs.dueShreds(Duration.days(30));
        const selected = due.find(({ orgId }) => orgId === org);
        expect(
          yield* purge.eraseUninstalled(
            org,
            workspace.sourceId,
            selected?.disabledAt ?? new Date(0)
          )
        ).toBe(true);

        const again = yield* installWorkspace(org, {
          teamId: workspace.teamId,
        });
        expect(again.sourceId).not.toBe(workspace.sourceId);
        yield* chooseChannel(again, "CWIPE");
        const later = yield* nowMillis;
        yield* post(again, later, message("CWIPE", slackTs(later, 2), "new"));
        yield* wipe;

        expect((yield* installs.token(org, again.sourceId))._tag).toBe("Some");
        expect(
          yield* rows(
            sql`select 1 from ledger.sources where org_id = ${org} and id = ${workspace.sourceId} and enabled`
          )
        ).toEqual([]);
        expect(yield* readableCount(org)).toBe(1);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "An install saved onto a source erased since its owner was read is refused",
    () =>
      Effect.gen(function* () {
        const installs = yield* SlackInstalls;
        const purge = yield* SlackPurgeStore;
        const { org, workspace } = yield* setup("erasedsave", "CERSV");
        yield* purge.eraseSource(org, workspace.sourceId);

        const saved = yield* installs.save(org, workspace.sourceId, {
          apiAppId: workspace.appId,
          botToken: Redacted.make("xoxb-late"),
          botUserId: workspace.botUserId,
          enterpriseId: undefined,
          installedBy: "usr_admin",
          isEnterpriseInstall: false,
          scopes: [],
          teamId: workspace.teamId,
          workspaceKey: workspace.teamId,
        });

        expect(saved).toBe(false);
        expect(
          yield* rows(
            sql`select 1 from ledger.sources where org_id = ${org} and id = ${workspace.sourceId} and enabled`
          )
        ).toEqual([]);
        expect((yield* installs.token(org, workspace.sourceId))._tag).toBe(
          "None"
        );
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A delayed tokens_revoked or app_uninstalled from an earlier install does not disable a reinstall",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("delayed", "CDLY");
        const installs = yield* SlackInstalls;
        yield* deliver(
          workspace,
          { type: "app_uninstalled" },
          { nowMillis: at, eventTime: Math.floor(at / 1000) - 3600 }
        );
        const route = yield* installs.route({
          apiAppId: workspace.appId,
          teamId: workspace.teamId,
          enterpriseId: undefined,
        });
        expect(route._tag === "Some" && route.value.enabled).toBe(true);
        const posted = yield* post(
          workspace,
          at,
          message("CDLY", slackTs(at, 1), "still on")
        );
        expect(posted).toEqual({ _tag: "ack", outcome: "accepted" });
        expect((yield* eventRows(org)).length).toBe(1);
      })
  );
});
