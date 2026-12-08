import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either, Option } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { personOf } from "../../src/schema/person-of";
import { readDmRoute } from "../../src/sources/slack/store/connection-repository";
import { SlackConnections } from "../../src/sources/slack/store/slack-connections";
import { slackTeams } from "../../src/sources/slack/store/slack-teams";
import { SlackTargets } from "../../src/sources/slack/targets/slack-targets";
import { APP_BOT_USER, writesOf } from "../support/slack-fake";
import { nowMillis } from "../support/test-intake";
import {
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
const ORG = "organization" as const;

const choice = (channel: string) => ({ channel, backfillDays: 0 });

const failureOf = <A, E extends { readonly _tag: string }>(
  result: Either.Either<A, E>
) => (Either.isLeft(result) ? result.left._tag : "ok");

const connectOrganization = (org: string, teamId?: string) =>
  installWorkspace(org, {
    bot: APP_BOT_USER,
    ...(teamId === undefined ? {} : { teamId }),
  });

const teamOf = (org: string) =>
  Effect.flatMap(LedgerDatabase, (db) => slackTeams(db, org, "per_nobody"));

it.live(slackLayer)("slack organization connection", (test) => {
  test.effect(
    "An admin's organization connection joins only the public channels they pick, and posts nothing",
    () =>
      Effect.gen(function* () {
        fake.calls.length = 0;
        fake.channels.clear();
        const org = `org_slack_bot_${RUN}`;
        const workspace = yield* connectOrganization(org);
        const targets = yield* SlackTargets;
        slackChannel("CBOTPUB", { name: "alerts", members: ["USOMEONE"] });
        slackChannel("CBOTPRIV", { isPrivate: true, members: ["USOMEONE"] });
        slackChannel("CBOTEXT", { isExtShared: true, members: ["USOMEONE"] });
        const listed = yield* targets.list(
          org,
          workspace.sourceId,
          ADMIN.userId,
          undefined,
          ORG
        );
        expect(listed.items.map((item) => item.id)).toEqual(["CBOTPUB"]);
        const results = yield* Effect.forEach(
          [
            [MEMBER, "CBOTPUB"],
            [ADMIN, "CBOTPRIV"],
            [ADMIN, "CBOTEXT"],
            [ADMIN, "CBOTPUB"],
          ] as const,
          ([actor, channel]) =>
            Effect.either(
              targets.choose(
                org,
                workspace.sourceId,
                actor,
                choice(channel),
                ORG
              )
            )
        );
        expect(results.map(failureOf)).toEqual([
          "ChooseForbidden",
          "NotChoosable",
          "NotChoosable",
          "ok",
        ]);
        expect(
          writesOf(fake).map((call) => [
            call.method,
            call.params.get("channel"),
            fake.tokens.get(call.token ?? ""),
          ])
        ).toEqual([["conversations.join", "CBOTPUB", APP_BOT_USER]]);
        expect(fake.channels.get("CBOTPRIV")?.members).toEqual(["USOMEONE"]);
        expect(fake.channels.get("CBOTEXT")?.members).toEqual(["USOMEONE"]);
        expect(yield* channelRow(org, "CBOTPUB")).toMatchObject({
          state: "recording",
          pause_reason: null,
        });
        const at = yield* nowMillis;
        expect(
          yield* deliver(workspace, message("CBOTPUB", slackTs(at, 1), "up"), {
            nowMillis: at,
          })
        ).toEqual({ _tag: "ack", outcome: "accepted" });
        expect(yield* teamOf(org)).toEqual([
          expect.objectContaining({
            people: 0,
            connected: false,
            organization: true,
          }),
        ]);
      })
  );

  test.effect(
    "Organization and personal connections feed one source, a personally covered channel needs no join, and a message lands once",
    () =>
      Effect.gen(function* () {
        fake.calls.length = 0;
        const org = `org_slack_both_${RUN}`;
        slackChannel("CBOTH", { name: "eng", members: ["UADMIN"] });
        const person = yield* installWorkspace(org);
        const bot = yield* connectOrganization(org, person.teamId);
        expect(bot.sourceId).toBe(person.sourceId);
        const targets = yield* SlackTargets;
        yield* targets.choose(
          org,
          person.sourceId,
          ADMIN,
          choice("CBOTH"),
          ORG
        );
        expect(writesOf(fake)).toEqual([]);
        expect(fake.channels.get("CBOTH")?.members).toEqual(["UADMIN"]);
        const at = yield* nowMillis;
        const ts = slackTs(at, 1);
        yield* deliver(person, message("CBOTH", ts, "ship it"), {
          nowMillis: at,
        });
        yield* deliver(bot, message("CBOTH", ts, "ship it"), {
          nowMillis: at,
        });
        yield* drain;
        expect(
          (yield* eventRows(org)).filter(
            (row) => row.type === "slack.message.posted"
          )
        ).toHaveLength(1);
        expect(yield* teamOf(org)).toEqual([
          expect.objectContaining({ people: 1, organization: true }),
        ]);
        yield* targets.save(org, person.sourceId, ADMIN, ["CBOTH"]);
        expect(writesOf(fake)).toEqual([]);
      })
  );

  test.effect(
    "Connecting personal Slack after the organization keeps the bot, and revoking the person's token leaves the bot connected",
    () =>
      Effect.gen(function* () {
        const org = `org_slack_botkept_${RUN}`;
        const bot = yield* connectOrganization(org);
        const person = yield* installWorkspace(org, { teamId: bot.teamId });
        expect(person.sourceId).toBe(bot.sourceId);
        const admin = personOf(ADMIN.userId);
        const db = yield* LedgerDatabase;
        const connections = yield* SlackConnections;
        const botHolder = () =>
          Effect.map(
            connections.holder(org, bot.sourceId, { bot: true }),
            Option.map((holder) => holder.slackUserId)
          );
        expect(yield* slackTeams(db, org, admin)).toEqual([
          expect.objectContaining({
            people: 1,
            connected: true,
            organization: true,
          }),
        ]);
        expect(yield* botHolder()).toEqual(Option.some(APP_BOT_USER));
        const at = yield* nowMillis;
        yield* deliver(
          person,
          { type: "tokens_revoked", tokens: { oauth: [person.slackUserId] } },
          { nowMillis: at }
        );
        expect(yield* slackTeams(db, org, admin)).toEqual([
          expect.objectContaining({
            people: 0,
            connected: false,
            organization: true,
          }),
        ]);
        expect(yield* botHolder()).toEqual(Option.some(APP_BOT_USER));
        expect(
          Option.map(
            yield* readDmRoute(db, org, admin),
            (route) => route.source_id
          )
        ).toEqual(Option.some(bot.sourceId));
      })
  );

  test.effect(
    "The bot never makes a channel readable: once it turns shared, or the bot is revoked, it stops unless a person is in it",
    () =>
      Effect.gen(function* () {
        fake.channels.clear();
        const org = `org_slack_botgone_${RUN}`;
        const workspace = yield* connectOrganization(org);
        const targets = yield* SlackTargets;
        slackChannel("CBOTSHARE", { members: ["USOMEONE"] });
        slackChannel("CBOTREVOKE", { members: ["USOMEONE"] });
        for (const channel of ["CBOTSHARE", "CBOTREVOKE"]) {
          yield* targets.choose(
            org,
            workspace.sourceId,
            ADMIN,
            choice(channel),
            ORG
          );
        }
        const at = yield* nowMillis;
        yield* deliver(
          workspace,
          { type: "channel_shared", channel: "CBOTSHARE" },
          { nowMillis: at }
        );
        expect(yield* channelRow(org, "CBOTSHARE")).toMatchObject({
          state: "removed",
          pause_reason: "no_member",
        });
        expect(
          yield* rows<{ viewers: string[] }>(
            sql`select viewers from ledger.restricted_scopes where org_id = ${org}`
          )
        ).toEqual([{ viewers: [] }]);
        expect(yield* channelRow(org, "CBOTREVOKE")).toMatchObject({
          state: "recording",
        });
        yield* deliver(
          workspace,
          { type: "tokens_revoked", tokens: { bot: [APP_BOT_USER] } },
          { nowMillis: at }
        );
        expect(yield* channelRow(org, "CBOTREVOKE")).toMatchObject({
          state: "removed",
          pause_reason: "no_member",
        });
        expect(yield* teamOf(org)).toEqual([
          expect.objectContaining({ organization: false }),
        ]);
      })
  );
});
