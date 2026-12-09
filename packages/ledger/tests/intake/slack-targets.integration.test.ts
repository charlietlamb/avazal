import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either } from "effect";
import { personOf } from "../../src/schema/person-of";
import { SlackTargets } from "../../src/sources/slack/targets/slack-targets";
import { APP_BOT_USER, writesOf } from "../support/slack-fake";
import { nowMillis } from "../support/test-intake";
import {
  bodyOf,
  channelRow,
  deliver,
  drain,
  eventRows,
  fake,
  installWorkspace,
  message,
  RUN,
  slackChannel,
  slackLayer,
  slackTs,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const ADMIN = { label: "@ada", role: "admin", userId: "usr_admin" } as const;
const MEMBER = { label: "@max", role: "member", userId: "usr_member" } as const;

const setup = (name: string) =>
  Effect.gen(function* () {
    fake.calls.length = 0;
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    return { org, workspace, targets: yield* SlackTargets };
  });

const methods = () => fake.calls.map((call) => call.method);

const failureOf = <A, E extends { readonly _tag: string }>(
  result: Either.Either<A, E>
) => (Either.isLeft(result) ? result.left._tag : "ok");

it.live(slackLayer)("slack channel choice", (test) => {
  test.effect(
    "Choosing a channel records it with the person's own token, without joining or posting, and starts its backfill",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("choose");
        slackChannel("CCH1", { name: "checkout" });
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CCH1",
          backfillDays: 7,
        });
        expect(writesOf(fake)).toEqual([]);
        expect(fake.channels.get("CCH1")?.members).not.toContain(APP_BOT_USER);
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
          { nowMillis: at }
        );
        expect(live).toEqual({ _tag: "ack", outcome: "accepted" });
      })
  );

  test.effect(
    "Deselecting stops intake at once without posting and appends avazal.source.target_removed",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("deselect");
        slackChannel("CCH2", { name: "general" });
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CCH2",
          backfillDays: 0,
        });
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CCH2");
        const at = yield* nowMillis;
        const after = yield* deliver(
          workspace,
          message("CCH2", slackTs(at, 1), "late"),
          { nowMillis: at }
        );
        expect(after).toEqual({ _tag: "ack", outcome: "dropped" });
        expect(writesOf(fake)).toEqual([]);
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "avazal.source.target_added",
          "avazal.source.target_removed",
        ]);
        expect(yield* bodyOf(org, "CCH2:removed:%")).toMatchObject({
          title: "Stopped recording #general",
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

  test.effect(
    "Anyone may choose a channel once they connect their own Slack, but only one they are in",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("who");
        slackChannel("CMINE");
        slackChannel("CNOTMINE", { members: ["USOMEONE"] });
        const choice = (channel: string) => ({ channel, backfillDays: 0 });
        const unconnected = yield* Effect.either(
          targets.choose(org, workspace.sourceId, MEMBER, choice("CMINE"))
        );
        yield* installWorkspace(org, {
          teamId: workspace.teamId,
          userId: MEMBER.userId,
          slackUserId: "UMEMBER",
        });
        slackChannel("CMINE", { members: ["UADMIN", "UMEMBER"] });
        const connected = yield* Effect.either(
          targets.choose(org, workspace.sourceId, MEMBER, choice("CMINE"))
        );
        const outside = yield* Effect.either(
          targets.choose(org, workspace.sourceId, ADMIN, choice("CNOTMINE"))
        );
        expect([unconnected, connected, outside].map(failureOf)).toEqual([
          "InstallMissing",
          "ok",
          "NotChoosable",
        ]);
        expect(writesOf(fake)).toEqual([]);
      })
  );

  test.effect(
    "Private and Slack Connect channels the person is in are recorded under a member-only scope, and archived ones are refused",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("restricted");
        slackChannel("CPRIVATE", { name: "secret", isPrivate: true });
        slackChannel("CCONNECT", { name: "partners", isExtShared: true });
        slackChannel("CARCHIVED", { isArchived: true });
        for (const channel of ["CPRIVATE", "CCONNECT"]) {
          yield* targets.choose(org, workspace.sourceId, ADMIN, {
            channel,
            backfillDays: 0,
          });
        }
        const archived = yield* Effect.either(
          targets.choose(org, workspace.sourceId, ADMIN, {
            channel: "CARCHIVED",
            backfillDays: 0,
          })
        );
        expect(failureOf(archived)).toBe("NotChoosable");
        expect(
          yield* rows<{ key_scope: string; viewers: string[] }>(
            sql`select key_scope, viewers from ledger.restricted_scopes where org_id = ${org} order by key_scope`
          )
        ).toEqual(
          ["CCONNECT", "CPRIVATE"].map((channel) => ({
            key_scope: `ledger:${org}:${workspace.sourceId}:${channel}`,
            viewers: [personOf(ADMIN.userId)],
          }))
        );
        expect(yield* bodyOf(org, "CPRIVATE:added:%")).toMatchObject({
          title: "Started recording #secret",
          data: { target: "CPRIVATE", name: "secret", restricted: true },
        });
        expect(
          yield* rows<{ key_scope: string }>(
            sql`select key_scope from ledger.events where org_id = ${org} and logical_id like ${"%:CPRIVATE:added:%"}`
          )
        ).toEqual([
          { key_scope: `ledger:${org}:${workspace.sourceId}:CPRIVATE` },
        ]);
        expect(writesOf(fake)).toEqual([]);
      })
  );

  test.effect(
    "The channel list shows only channels the person is in, with their state and a backfill estimate",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("list");
        fake.channels.clear();
        slackChannel("CLIST1", { name: "one" });
        slackChannel("CLIST2", { name: "two" });
        slackChannel("CLIST3", { name: "partners", isExtShared: true });
        slackChannel("CLIST4", { name: "elsewhere", members: ["USOMEONE"] });
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CLIST1",
          backfillDays: 0,
        });
        const listed = yield* targets.list(
          org,
          workspace.sourceId,
          ADMIN.userId,
          undefined
        );
        expect(
          listed.items.map((item) => [item.id, item.state, item.restricted])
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
        slackChannel("CSAVE1");
        slackChannel("CSAVE2");
        slackChannel("CSAVE3");
        yield* targets.save(org, workspace.sourceId, ADMIN, [
          "CSAVE1",
          "CSAVE2",
        ]);
        yield* targets.save(org, workspace.sourceId, ADMIN, [
          "CSAVE2",
          "CSAVE3",
        ]);
        const listed = yield* targets.list(
          org,
          workspace.sourceId,
          ADMIN.userId,
          undefined
        );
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
      slackChannel("CTWICE");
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
    "A re-chosen channel starts a new generation and never reopens shredded data",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("regen");
        slackChannel("CREGEN");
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

  test.effect(
    "A Slack Connect channel the app is not in is captured, and Slack shows no sign of the app",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* setup("nojoin");
        const at = yield* nowMillis;
        const history = [
          {
            type: "message",
            ts: slackTs(at, 1),
            user: "UPARTNER",
            text: "partner alert",
          },
          {
            type: "message",
            subtype: "bot_message",
            ts: slackTs(at, 2),
            bot_id: "BALERTS",
            text: "pager: checkout down",
          },
        ];
        slackChannel("CEXT", {
          name: "acme-partners",
          isExtShared: true,
          members: ["UADMIN", "UPARTNER"],
          messages: history,
        });
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CEXT",
          backfillDays: 7,
        });
        const live = yield* deliver(
          workspace,
          message("CEXT", slackTs(at, 3), "live from partner", {
            user: "UPARTNER",
            is_ext_shared_channel: true,
          }),
          { nowMillis: at }
        );
        expect(live).toEqual({ _tag: "ack", outcome: "accepted" });
        yield* drain;
        expect(
          (yield* eventRows(org))
            .filter((row) => row.type === "slack.message.posted")
            .map((row) => row.subject)
        ).toContain(`slack:CEXT:${slackTs(at, 3)}`);
        expect(writesOf(fake)).toEqual([]);
        expect(methods()).not.toContain("conversations.join");
        const channel = fake.channels.get("CEXT");
        expect(channel?.members).toEqual(["UADMIN", "UPARTNER"]);
        expect(
          (channel?.messages ?? []).filter(
            (posted) =>
              "subtype" in posted &&
              ["channel_join", "bot_add", "group_join"].includes(
                String(posted.subtype)
              )
          )
        ).toEqual([]);
        expect(
          new Set(
            fake.calls
              .filter((call) => call.method !== "oauth.v2.access")
              .map((call) => fake.tokens.get(call.token ?? ""))
          )
        ).toEqual(new Set(["UADMIN"]));
      })
  );
});
