import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Headers } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Either } from "effect";
import { personOf } from "../../src/schema/person-of";
import { SlackDoor } from "../../src/sources/slack/door/slack-door";
import { SlackOAuth } from "../../src/sources/slack/install/slack-oauth";
import { nowMillis } from "../support/test-intake";
import {
  agentAsks,
  chooseChannel,
  deliver,
  deliveryRows,
  drain,
  eventRows,
  fake,
  installWorkspace,
  message,
  PERSONAL,
  RUN,
  signedSlack,
  slackLayer,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const door = (body: unknown, at: number, extra: Record<string, string> = {}) =>
  Effect.flatMap(SlackDoor, (slack) =>
    slack.events(signedSlack(body, at, extra))
  ).pipe(Effect.either);

it.live(slackLayer)("slack install and door", (test) => {
  test.effect(
    "Connecting Slack stores the person's sealed user token and records nothing",
    () =>
      Effect.gen(function* () {
        const org = `org_slack_install_${RUN}`;
        const workspace = yield* installWorkspace(org);
        const [install] = yield* rows<{
          token: Uint8Array;
          scopes: string[];
          user_id: string;
          workspace_key: string;
        }>(
          sql`select k.token, k.scopes, k.user_id, i.workspace_key from ledger.slack_connections k
            join ledger.slack_installs i on i.org_id = k.org_id and i.source_id = k.source_id where k.org_id = ${org}`
        );
        const token = fake.grants
          .values()
          .toArray()
          .find((grant) => grant.teamId === workspace.teamId)?.token;
        expect(install?.token.byteLength).toBeGreaterThan(0);
        expect(Buffer.from(install?.token ?? []).includes(token ?? "")).toBe(
          false
        );
        expect(install?.workspace_key).toBe(workspace.teamId);
        expect(install?.user_id).toBe(workspace.userId);
        expect(install?.scopes).toEqual([
          "channels:read",
          "channels:history",
          "groups:read",
          "groups:history",
          "users:read",
          "users:read.email",
        ]);
        expect(
          new URL(
            yield* Effect.flatMap(SlackOAuth, (oauth) =>
              oauth.start(org, workspace.userId, PERSONAL)
            )
          ).searchParams.get("scope")
        ).toBeNull();
        expect(
          yield* rows<{ actor: string; person_id: string; tier: string }>(
            sql`select actor, person_id, tier from ledger.identity_log where org_id = ${org}`
          )
        ).toEqual([
          {
            actor: `slack:user:${workspace.teamId}:UADMIN`,
            person_id: personOf("usr_admin"),
            tier: "verified",
          },
        ]);
        expect(yield* eventRows(org)).toEqual([]);
        expect(yield* deliveryRows(org)).toEqual([]);
      })
  );

  test.effect(
    "A forged or reused state is refused, and a second org cannot claim the workspace",
    () =>
      Effect.gen(function* () {
        const oauth = yield* SlackOAuth;
        const org = `org_slack_claim_${RUN}`;
        const workspace = yield* installWorkspace(org);
        const stranger = yield* oauth.start(org, "usr_admin", PERSONAL);
        const hijacked = yield* Effect.either(
          oauth.callback({
            code: "x",
            state: new URL(stranger).searchParams.get("state") ?? "",
            orgId: org,
            userId: "usr_other",
          })
        );
        const forged = yield* Effect.either(
          oauth.callback({
            code: "x",
            state: "forged",
            orgId: org,
            userId: "usr_admin",
          })
        );
        const url = yield* oauth.start(`${org}_other`, "usr_admin", PERSONAL);
        const state = new URL(url).searchParams.get("state") ?? "";
        const code = uniqueId("code");
        fake.grants.set(code, {
          appId: workspace.appId,
          userId: "UOTHER",
          teamId: workspace.teamId,
          teamName: "Autumn",
          token: "xoxp-other",
        });
        const grant = {
          code,
          state,
          orgId: `${org}_other`,
          userId: "usr_admin",
        };
        const claimed = yield* Effect.either(oauth.callback(grant));
        const reused = yield* Effect.either(oauth.callback(grant));
        expect(
          [hijacked, forged, claimed, reused].map((result) =>
            Either.isLeft(result) ? result.left._tag : "installed"
          )
        ).toEqual([
          "StateRejected",
          "StateRejected",
          "WorkspaceClaimed",
          "StateRejected",
        ]);
        expect(Either.isLeft(claimed) ? claimed.left : undefined).toMatchObject(
          {
            team: "Autumn",
            workspaceKey: workspace.teamId,
            orgId: `${org}_other`,
            claimedBy: org,
          }
        );
      })
  );

  test.effect(
    "Connecting to a known Slack source asks Slack for that workspace, and the organization asks for bot scopes",
    () =>
      Effect.gen(function* () {
        const oauth = yield* SlackOAuth;
        const org = `org_slack_team_${RUN}`;
        const personal = new URL(
          yield* oauth.start(org, "usr_admin", {
            bot: false,
            teamId: "TAUTUMN",
          })
        ).searchParams;
        const organization = new URL(
          yield* oauth.start(org, "usr_admin", {
            bot: true,
            teamId: "TAUTUMN",
          })
        ).searchParams;
        expect([
          personal.get("team"),
          personal.get("user_scope"),
          personal.get("scope"),
        ]).toEqual([
          "TAUTUMN",
          "channels:read,channels:history,groups:read,groups:history,users:read,users:read.email",
          null,
        ]);
        expect([
          organization.get("team"),
          organization.get("scope"),
          organization.get("user_scope"),
        ]).toEqual([
          "TAUTUMN",
          "app_mentions:read,im:history,im:read,im:write,channels:read,channels:history,channels:join,chat:write,users:read,users:read.email",
          null,
        ]);
      })
  );

  test.effect(
    "A message in a channel the connected person joined, but nobody chose, stores no delivery",
    () =>
      Effect.gen(function* () {
        const org = `org_slack_unchosen_${RUN}`;
        const workspace = yield* installWorkspace(org);
        const at = yield* nowMillis;
        const joined = yield* deliver(
          workspace,
          {
            type: "member_joined_channel",
            user: workspace.slackUserId,
            channel: "CINVITED",
            channel_type: "C",
          },
          { nowMillis: at }
        );
        const posted = yield* deliver(
          workspace,
          message("CINVITED", slackTs(at, 1), "hello"),
          { nowMillis: at }
        );
        expect([joined, posted]).toEqual([
          { _tag: "ack", outcome: "dropped" },
          { _tag: "ack", outcome: "dropped" },
        ]);
        expect(yield* deliveryRows(org)).toEqual([]);
      })
  );

  test.effect(
    "Slack v0 vectors: a tampered byte, a stale timestamp and a retry with x-slack-retry-num",
    () =>
      Effect.gen(function* () {
        const org = `org_slack_v0_${RUN}`;
        const workspace = yield* installWorkspace(org);
        yield* chooseChannel(workspace, "CV0");
        const at = yield* nowMillis;
        const body = {
          type: "event_callback",
          api_app_id: workspace.appId,
          team_id: workspace.teamId,
          event_id: uniqueId("Ev"),
          event_time: Math.floor(at / 1000),
          event: message("CV0", slackTs(at, 1), "hello"),
        };
        const good = signedSlack(body, at);
        const tampered = {
          ...good,
          body: new TextEncoder().encode(
            JSON.stringify(body).replace("hello", "hellp")
          ),
        };
        const stale = signedSlack(body, at - 6 * 60_000);
        const results = yield* Effect.all(
          [
            tampered,
            stale,
            signedSlack(body, at, { "x-slack-retry-num": "1" }),
          ].map((delivery) =>
            Effect.flatMap(SlackDoor, (slack) => slack.events(delivery)).pipe(
              Effect.either
            )
          )
        );
        expect(
          results.map((result) =>
            Either.isLeft(result) ? result.left._tag : result.right
          )
        ).toEqual([
          "SignatureRejected",
          "SignatureRejected",
          { _tag: "ack", outcome: "accepted" },
        ]);
        expect(
          (yield* Effect.flatMap(SlackDoor, (slack) =>
            slack.events({ body: good.body, headers: Headers.empty })
          ).pipe(Effect.either))._tag
        ).toBe("Left");
      })
  );

  test.effect("url_verification answers the challenge", () =>
    Effect.gen(function* () {
      const at = yield* nowMillis;
      const reply = yield* door(
        {
          type: "url_verification",
          challenge: "3eZbrw1aBm2rZgRNFdxV2595E9CY3gmdALWMmHkvFXO7tYXAYM8P",
          token: "t",
        },
        at
      );
      expect(reply).toEqual(
        Either.right({
          _tag: "challenge",
          challenge: "3eZbrw1aBm2rZgRNFdxV2595E9CY3gmdALWMmHkvFXO7tYXAYM8P",
        })
      );
    })
  );

  test.effect(
    "DMs and mentions are handed to the agent, other messages are not",
    () =>
      Effect.gen(function* () {
        const workspace = yield* installWorkspace(`org_slack_agent_${RUN}`);
        const at = yield* nowMillis;
        const dm = message("DASK", slackTs(at, 1), "what needs me?", {
          channel_type: "im",
        });
        const mention = {
          type: "app_mention",
          channel: "CASK",
          user: "UAUTHOR",
          ts: slackTs(at, 2),
          text: "<@UBOT> what changed?",
        };
        agentAsks.length = 0;
        for (const event of [
          dm,
          mention,
          message("CASK", slackTs(at, 3), "just chatting"),
          message("DASK", slackTs(at, 4), "bot", {
            channel_type: "im",
            bot_id: "B1",
          }),
          { ...mention, ts: slackTs(at, 5), bot_id: "B2" },
          { ...mention, ts: slackTs(at, 6), user: undefined },
        ]) {
          yield* deliver(workspace, event, { nowMillis: at });
        }
        expect(agentAsks).toEqual([
          {
            channel: "DASK",
            direct: true,
            text: "what needs me?",
            ts: dm.ts,
            user: "UAUTHOR",
          },
          {
            channel: "CASK",
            direct: false,
            text: mention.text,
            ts: mention.ts,
            user: "UAUTHOR",
          },
        ]);
      })
  );

  test.effect("An event_id redelivery adds nothing", () =>
    Effect.gen(function* () {
      const org = `org_slack_redeliver_${RUN}`;
      const workspace = yield* installWorkspace(org);
      yield* chooseChannel(workspace, "CRE");
      const at = yield* nowMillis;
      const event = message("CRE", slackTs(at, 1), "once");
      const first = yield* deliver(workspace, event, {
        id: "EvRE1",
        nowMillis: at,
      });
      const retry = yield* deliver(workspace, event, {
        id: "EvRE1",
        nowMillis: at,
        retry: 2,
      });
      yield* drain;
      expect([first, retry]).toEqual([
        { _tag: "ack", outcome: "accepted" },
        { _tag: "ack", outcome: "duplicate" },
      ]);
      expect((yield* deliveryRows(org)).length).toBe(1);
      expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
        "slack.message.posted",
      ]);
    })
  );

  test.effect(
    "An org-wide Enterprise Grid install with no team is keyed on the enterprise and routes its events",
    () =>
      Effect.gen(function* () {
        const enterprise = uniqueId("E");
        const org = `org_slack_orgwide_${RUN}`;
        const grid = yield* installWorkspace(org, {
          enterpriseId: enterprise,
          isEnterpriseInstall: true,
          orgWide: true,
        });
        const [install] = yield* rows<{
          workspace_key: string;
          team_id: string;
        }>(
          sql`select workspace_key, team_id from ledger.slack_installs where org_id = ${org}`
        );
        expect(install).toEqual({
          workspace_key: enterprise,
          team_id: enterprise,
        });
        yield* chooseChannel(grid, "CORGWIDE");
        const at = yield* nowMillis;
        const posted = yield* deliver(
          grid,
          message("CORGWIDE", slackTs(at, 1), "org wide"),
          { nowMillis: at }
        );
        yield* drain;
        expect(posted).toEqual({ _tag: "ack", outcome: "accepted" });
        expect((yield* eventRows(org)).length).toBe(1);
      })
  );

  test.effect(
    "Enterprise routing finds the source by enterprise_id and team_id",
    () =>
      Effect.gen(function* () {
        const enterprise = uniqueId("E");
        const org = `org_slack_grid_${RUN}`;
        const grid = yield* installWorkspace(org, {
          enterpriseId: enterprise,
          isEnterpriseInstall: true,
        });
        const single = yield* installWorkspace(`${org}_single`);
        yield* chooseChannel(grid, "CGRID");
        yield* chooseChannel(single, "CSINGLE");
        const at = yield* nowMillis;
        const viaOtherTeam = yield* deliver(
          { ...grid, teamId: uniqueId("TOTHER") },
          message("CGRID", slackTs(at, 1), "grid"),
          { nowMillis: at }
        );
        const viaTeam = yield* deliver(
          single,
          message("CSINGLE", slackTs(at, 2), "single"),
          { nowMillis: at }
        );
        const wrongApp = yield* deliver(
          { ...single, appId: "A_OTHER" },
          message("CSINGLE", slackTs(at, 3), "other app"),
          { nowMillis: at }
        );
        yield* drain;
        expect([viaOtherTeam, viaTeam, wrongApp]).toEqual([
          { _tag: "ack", outcome: "accepted" },
          { _tag: "ack", outcome: "accepted" },
          { _tag: "ack", outcome: "dropped" },
        ]);
        expect((yield* eventRows(org)).length).toBe(1);
        expect((yield* eventRows(`${org}_single`)).length).toBe(1);
      })
  );
});
