import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, ConfigProvider, Effect } from "effect";
import { SlackOAuth } from "../../src/sources/slack/install/slack-oauth";
import { SlackConnections } from "../../src/sources/slack/store/slack-connections";
import { SlackInstalls } from "../../src/sources/slack/store/slack-installs";
import {
  actors,
  fake,
  installWorkspace,
  slackLayer,
  uniqueId,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const grants = (org: string) =>
  rows<{ bot: boolean; generation: string | null; active: boolean }>(
    sql`select bot, bot_grant_generation as generation, token is not null as active
      from ledger.slack_connections where org_id = ${org} order by bot`
  );

const recording = (enabled?: boolean) =>
  Effect.withConfigProvider(
    ConfigProvider.fromMap(
      new Map(
        enabled === undefined
          ? []
          : [["LEDGER_ORGANIZATION_BOT_GRANTS", String(enabled)]]
      )
    )
  );

it.live(slackLayer)("Slack bot grant foundation", (test) => {
  test.effect("does not mark bot credentials by default", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_");
      yield* installWorkspace(org, { bot: "UBOT" }).pipe(recording());
      expect(yield* grants(org)).toEqual([
        { bot: true, generation: null, active: true },
      ]);
    })
  );

  test.effect("checks current admin authority after OAuth starts", () =>
    Effect.gen(function* () {
      const oauth = yield* SlackOAuth;
      const orgId = uniqueId("org_");
      const userId = uniqueId("usr_");
      const teamId = uniqueId("T");
      const code = uniqueId("code");
      actors.set(userId, { userId, label: "installer", role: "admin" });
      try {
        const url = yield* oauth.start(orgId, userId, { bot: true, teamId });
        const state = new URL(url).searchParams.get("state") ?? "";
        fake.grants.set(code, {
          appId: "A_LEDGER",
          userId: "UADMIN",
          bot: "UBOT",
          teamId,
          token: "fake-oauth-token",
        });
        actors.set(userId, { userId, label: "installer", role: "member" });
        const callback = oauth
          .callback({ code, state, orgId, userId })
          .pipe(recording(true), Effect.flip);
        expect(yield* callback).toMatchObject({
          _tag: "StateRejected",
          hint: "An organization admin must connect the Slack bot",
        });
        actors.set(userId, { userId, label: "installer", role: "admin" });
        expect(yield* callback).toMatchObject({
          _tag: "StateRejected",
          hint: "Connect Slack again from Sources",
        });
        expect(yield* grants(orgId)).toEqual([]);
      } finally {
        actors.delete(userId);
      }
    })
  );

  test.effect(
    "rotates bot generations and clears them on disconnect and uninstall without marking personal credentials",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_");
        const userId = uniqueId("usr_");
        const teamId = uniqueId("T");
        const connections = yield* SlackConnections;
        const installs = yield* SlackInstalls;
        const installBot = installWorkspace(org, {
          bot: "UBOT",
          userId,
          teamId,
        });
        const connectBot = installBot.pipe(recording(true));
        const generation = Effect.map(
          grants(org),
          (found) => found.find((row) => row.bot)?.generation ?? null
        );
        actors.set(userId, { userId, label: "installer", role: "admin" });
        try {
          const { sourceId } = yield* connectBot;
          const first = yield* generation;
          expect(first).toEqual(expect.any(String));
          const personal = yield* installWorkspace(org, { teamId }).pipe(
            recording(true)
          );
          expect(personal.sourceId).toBe(sourceId);
          expect(yield* grants(org)).toEqual([
            { bot: false, generation: null, active: true },
            { bot: true, generation: first, active: true },
          ]);

          expect((yield* connectBot).sourceId).toBe(sourceId);
          const second = yield* generation;
          expect(second).toEqual(expect.any(String));
          expect(second).not.toBe(first);

          yield* installBot.pipe(recording(false));
          expect(yield* grants(org)).toEqual([
            { bot: false, generation: null, active: true },
            { bot: true, generation: null, active: true },
          ]);
          yield* connectBot;
          expect(yield* connections.revoke(org, sourceId, { bot: true })).toBe(
            true
          );
          expect(yield* grants(org)).toEqual([
            { bot: false, generation: null, active: true },
            { bot: true, generation: null, active: false },
          ]);

          yield* connectBot;
          expect(yield* generation).toEqual(expect.any(String));
          const notice =
            Math.floor((yield* Clock.currentTimeMillis) / 1000) + 1;
          expect(yield* installs.disable(org, sourceId, notice)).toBe(true);
          expect(yield* grants(org)).toEqual([
            { bot: false, generation: null, active: false },
            { bot: true, generation: null, active: false },
          ]);
        } finally {
          actors.delete(userId);
        }
      })
  );
});
