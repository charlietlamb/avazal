import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Duration, Effect, TestClock, TestContext } from "effect";
import { personOf } from "../../src/schema/person-of";
import { UninstallSweep } from "../../src/sources/slack/lifecycle/uninstall-sweep";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { SlackConnections } from "../../src/sources/slack/store/slack-connections";
import { SlackInstalls } from "../../src/sources/slack/store/slack-installs";
import { SlackPurgeStore } from "../../src/sources/slack/store/slack-purge-store";
import {
  type Audience,
  audienceOf,
  sharedOnly,
  visible,
} from "../../src/store/visible";
import { nowMillis } from "../support/test-intake";
import {
  channelRow,
  chooseChannel,
  deliver,
  deliveryRows,
  drain,
  eventRows,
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

const tokenOf = (workspace: Workspace) =>
  Effect.flatMap(SlackConnections, (connections) =>
    connections.holder(workspace.orgId, workspace.sourceId, {
      userId: workspace.userId,
    })
  );

const viewersOf = (org: string, channel: string) =>
  rows<{ viewers: string[] }>(
    sql`select viewers from ledger.restricted_scopes where org_id = ${org} and key_scope like ${`%:${channel}`}`
  ).pipe(Effect.map((found) => found[0]?.viewers));

it.live(slackLayer)("slack channel lifecycle", (test) => {
  test.effect(
    "The connected person leaving a chosen channel stops capture, and their return resumes it",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("left", "CLEFT");
        yield* post(workspace, at, message("CLEFT", slackTs(at, 1), "before"));
        yield* deliver(
          workspace,
          {
            type: "member_left_channel",
            user: workspace.slackUserId,
            channel: "CLEFT",
          },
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
          pause_reason: "no_member",
        });
        yield* deliver(
          workspace,
          {
            type: "member_joined_channel",
            user: workspace.slackUserId,
            channel: "CLEFT",
            channel_type: "C",
          },
          { nowMillis: at }
        );
        expect(yield* channelRow(org, "CLEFT")).toMatchObject({
          state: "recording",
          pause_reason: null,
        });
        expect((yield* eventRows(org)).length).toBe(1);
      })
  );

  test.effect(
    "A channel made private keeps recording but only its connected members can see it",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("private", "CPRIV");
        yield* post(workspace, at, message("CPRIV", slackTs(at, 1), "open"));
        expect(yield* viewersOf(org, "CPRIV")).toBeUndefined();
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
        expect(yield* viewersOf(org, "CPRIV")).toEqual([
          personOf(workspace.userId),
        ]);
        const later = yield* post(
          workspace,
          at,
          message("CPRIV", slackTs(at, 3), "later", { channel_type: "group" })
        );
        expect(later).toEqual({ _tag: "ack", outcome: "accepted" });
        expect(yield* channelRow(org, "CPRIV")).toMatchObject({
          state: "recording",
        });
      })
  );

  test.effect(
    "A channel shared with another org, by event or by message flag, is restricted to its members and keeps recording",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("shared", "CSHARE");
        yield* deliver(
          workspace,
          {
            type: "channel_shared",
            channel: "CSHARE",
            connected_team_id: "TOTHER",
          },
          { nowMillis: at }
        );
        const after = yield* deliver(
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
        expect([after, viaFlag]).toEqual([
          { _tag: "ack", outcome: "accepted" },
          { _tag: "ack", outcome: "accepted" },
        ]);
        expect(yield* viewersOf(org, "CSHARE")).toEqual([
          personOf(workspace.userId),
        ]);
        expect(yield* viewersOf(flagged.org, "CFLAG")).toEqual([
          personOf(flagged.workspace.userId),
        ]);
      })
  );

  test.effect(
    "Private and Slack Connect messages are readable only by connected members of the channel, never by other people or org keys",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("readers", "CPUB");
        const outsider = yield* installWorkspace(org, {
          teamId: workspace.teamId,
          userId: "usr_outsider",
          slackUserId: "UOUTSIDER",
        });
        yield* chooseChannel(workspace, "CSECRET", { restricted: true });
        yield* chooseChannel(workspace, "CPARTNER", { restricted: true });
        yield* post(workspace, at, message("CPUB", slackTs(at, 1), "open"));
        yield* post(
          workspace,
          at,
          message("CSECRET", slackTs(at, 2), "secret", {
            channel_type: "group",
          })
        );
        yield* post(
          workspace,
          at,
          message("CPARTNER", slackTs(at, 3), "partner", {
            is_ext_shared_channel: true,
          })
        );
        const readable = (audience: Audience) =>
          rows<{ subject: string }>(
            sql`select e.subject from ledger.events e where e.type = 'slack.message.posted' and ${visible(audience, Number.MAX_SAFE_INTEGER)} order by e.subject`
          ).pipe(
            Effect.map((found) =>
              found.map(({ subject }) => subject.split(":")[1])
            )
          );
        expect(
          yield* readable(
            audienceOf({ orgId: org, person: personOf(workspace.userId) })
          )
        ).toEqual(["CPARTNER", "CPUB", "CSECRET"]);
        expect(
          yield* readable(
            audienceOf({ orgId: org, person: personOf(outsider.userId) })
          )
        ).toEqual(["CPUB"]);
        expect(yield* readable(sharedOnly(org))).toEqual(["CPUB"]);
        yield* deliver(
          workspace,
          {
            type: "member_left_channel",
            user: workspace.slackUserId,
            channel: "CSECRET",
          },
          { nowMillis: at }
        );
        expect(
          yield* readable(
            audienceOf({ orgId: org, person: personOf(workspace.userId) })
          )
        ).toEqual(["CPARTNER", "CPUB"]);
        expect(yield* channelRow(org, "CSECRET")).toMatchObject({
          state: "removed",
          pause_reason: "no_member",
        });
        const late = yield* deliver(
          workspace,
          message("CSECRET", slackTs(at, 4), "after leaving", {
            channel_type: "group",
          }),
          { nowMillis: at }
        );
        expect(late).toEqual({ _tag: "ack", outcome: "dropped" });
      })
  );

  test.effect(
    "Direct and group messages are never captured, even in a chosen conversation",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("dms", "DDM1");
        const results = yield* Effect.forEach(["im", "mpim"], (type, index) =>
          deliver(
            workspace,
            message("DDM1", slackTs(at, index + 1), "private", {
              channel_type: type,
            }),
            { nowMillis: at }
          )
        );
        expect(results).toEqual([
          { _tag: "ack", outcome: "ignored" },
          { _tag: "ack", outcome: "ignored" },
        ]);
        expect(yield* deliveryRows(org)).toEqual([]);
      })
  );

  test.effect("A channel_deleted shreds the channel's recorded messages", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("deleted", "CDELD");
      yield* post(workspace, at, message("CDELD", slackTs(at, 1), "gone"));
      yield* deliver(
        workspace,
        { type: "channel_deleted", channel: "CDELD" },
        { nowMillis: at }
      );
      yield* wipe;
      expect(yield* readableCount(org)).toBe(0);
      expect(yield* channelRow(org, "CDELD")).toMatchObject({
        state: "stopped",
      });
    })
  );

  test.effect(
    "A revoked user token drops that person's connection and stops channels nobody else connected is in",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("revoked", "CREV");
        yield* deliver(
          workspace,
          {
            type: "tokens_revoked",
            tokens: { oauth: [workspace.slackUserId] },
          },
          { nowMillis: at }
        );
        expect((yield* tokenOf(workspace))._tag).toBe("None");
        expect(yield* channelRow(org, "CREV")).toMatchObject({
          state: "removed",
          pause_reason: "no_member",
        });
        expect(
          yield* rows<{ enabled: boolean }>(
            sql`select enabled from ledger.sources where org_id = ${org} and id = ${workspace.sourceId}`
          )
        ).toEqual([{ enabled: true }]);
      })
  );

  test.effect(
    "Uninstall stops intake at once and deletes every token, shredding follows after 30 days, and a reinstall cancels it",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.now());
        const sweep = yield* UninstallSweep;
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
          { type: "app_uninstalled" },
          { nowMillis: at }
        );
        const dropped = yield* deliver(
          workspace,
          message("CUN", slackTs(at, 3), "after"),
          { nowMillis: at }
        );
        expect(dropped).toEqual({ _tag: "ack", outcome: "dropped" });
        expect((yield* tokenOf(workspace))._tag).toBe("None");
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

        expect((yield* tokenOf(again))._tag).toBe("Some");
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
          enterpriseId: undefined,
          installedBy: "usr_admin",
          isEnterpriseInstall: false,
          teamId: workspace.teamId,
          workspaceKey: workspace.teamId,
        });

        expect(saved).toBe(false);
        expect(
          yield* rows(
            sql`select 1 from ledger.sources where org_id = ${org} and id = ${workspace.sourceId} and enabled`
          )
        ).toEqual([]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A delayed app_uninstalled from an earlier install does not disable a reinstall",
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
