import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { SlackConnections } from "../../src/sources/slack/store/slack-connections";
import { nowMillis } from "../support/test-intake";
import {
  channelRow,
  chooseChannel,
  deliver,
  drain,
  installWorkspace,
  message,
  RUN,
  readableCount,
  slackChannel,
  slackLayer,
  slackTs,
  type Workspace,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const setup = (name: string, channel: string) =>
  Effect.gen(function* () {
    const org = `org_slack_re_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, channel);
    return { org, workspace, at: yield* nowMillis };
  });

const switchTo = (workspace: Workspace, enabled: boolean) =>
  Effect.flatMap(IntakeStore, (store) =>
    store.updateSource(workspace.orgId, workspace.sourceId, { enabled })
  );

const notice = (workspace: Workspace, at: number, type: string) =>
  deliver(workspace, { type }, { nowMillis: at, eventTime: at / 1000 + 5 });

const tokenOf = (workspace: Workspace) =>
  Effect.flatMap(SlackConnections, (connections) =>
    connections.holder(workspace.orgId, workspace.sourceId, {
      userId: workspace.userId,
    })
  );

const disabledAt = (workspace: Workspace) =>
  rows<{ disabled_at: Date | null }>(
    sql`select disabled_at from ledger.slack_installs where org_id = ${workspace.orgId} and source_id = ${workspace.sourceId}`
  ).pipe(Effect.map(([row]) => row?.disabled_at ?? null));

it.live(slackLayer)("slack disconnect and reconnect", (test) => {
  test.effect(
    "Switching a source off and on in the dashboard keeps its token and channels, and drops messages sent while off",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("toggle", "CTOG");
        yield* switchTo(workspace, false);
        const off = yield* deliver(
          workspace,
          message("CTOG", slackTs(at, 1), "while off"),
          { nowMillis: at }
        );
        expect(off).toEqual({ _tag: "ack", outcome: "dropped" });
        yield* switchTo(workspace, true);
        expect((yield* tokenOf(workspace))._tag).toBe("Some");
        expect((yield* channelRow(org, "CTOG"))?.state).toBe("recording");
        const on = yield* deliver(
          workspace,
          message("CTOG", slackTs(at, 2), "back on"),
          { nowMillis: at }
        );
        expect(on).toEqual({ _tag: "ack", outcome: "accepted" });
        yield* drain;
        expect(yield* readableCount(org)).toBe(1);
      })
  );

  test.effect(
    "Slack's uninstall while the source is off in the dashboard still deletes the token and starts the 30 days",
    () =>
      Effect.gen(function* () {
        const { workspace, at } = yield* setup("offuninstall", "COFF");
        yield* switchTo(workspace, false);
        yield* notice(workspace, at, "app_uninstalled");
        expect((yield* tokenOf(workspace))._tag).toBe("None");
        expect(yield* disabledAt(workspace)).not.toBeNull();
      })
  );

  test.effect(
    "A message deleted in Slack while the source is off in the dashboard is still erased",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("offdelete", "CDEL");
        const ts = slackTs(at, 1);
        yield* deliver(workspace, message("CDEL", ts, "walrus secret"), {
          nowMillis: at,
        });
        yield* drain;
        expect(yield* readableCount(org)).toBe(1);
        yield* switchTo(workspace, false);
        yield* deliver(
          workspace,
          {
            type: "message",
            subtype: "message_deleted",
            channel: "CDEL",
            channel_type: "channel",
            ts: `${ts}1`,
            deleted_ts: ts,
            previous_message: { ts, user: "UAUTHOR", text: "walrus secret" },
          },
          { nowMillis: at }
        );
        const erased = yield* rows<{ scope: string }>(
          sql`select scope from ledger.erasures where org_id = ${org}`
        );
        expect(erased).toEqual([{ scope: "message" }]);
      })
  );

  test.effect(
    "Leaving and rejoining a channel while the source is off keeps the choice but captures nothing until it is on",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("offjoin", "CJOIN");
        yield* switchTo(workspace, false);
        yield* deliver(
          workspace,
          { type: "channel_left", channel: "CJOIN" },
          { nowMillis: at }
        );
        expect((yield* channelRow(org, "CJOIN"))?.state).toBe("removed");
        yield* deliver(
          workspace,
          {
            type: "member_joined_channel",
            user: workspace.slackUserId,
            channel: "CJOIN",
            channel_type: "C",
          },
          { nowMillis: at }
        );
        expect((yield* channelRow(org, "CJOIN"))?.state).toBe("recording");
        const off = yield* deliver(
          workspace,
          message("CJOIN", slackTs(at, 1), "while off"),
          { nowMillis: at }
        );
        expect(off).toEqual({ _tag: "ack", outcome: "dropped" });
      })
  );

  test.effect(
    "Turning on a source Slack uninstalled asks for a reinstall, and reinstalling reattaches it with its channels",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("reinstall", "CRE");
        yield* notice(workspace, at, "app_uninstalled");
        const refused = yield* Effect.flip(switchTo(workspace, true));
        expect(refused._tag).toBe("SlackReinstallRequired");
        const store = yield* IntakeStore;
        const source = yield* store.source(org, workspace.sourceId);
        expect(source._tag === "Some" && source.value.enabled).toBe(false);
        slackChannel("CRE");
        const again = yield* installWorkspace(org, {
          teamId: workspace.teamId,
        });
        expect(again.sourceId).toBe(workspace.sourceId);
        expect(yield* disabledAt(workspace)).toBeNull();
        expect((yield* channelRow(org, "CRE"))?.state).toBe("recording");
        const later = yield* nowMillis;
        const accepted = yield* deliver(
          again,
          message("CRE", slackTs(later, 1), "after reinstall"),
          { nowMillis: later }
        );
        expect(accepted).toEqual({ _tag: "ack", outcome: "accepted" });
      })
  );
});
