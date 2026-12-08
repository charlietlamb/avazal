import { expect } from "bun:test";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import {
  SlackConnections,
  SlackConnectionsLive,
} from "@avazal/ledger/sources/slack/store/slack-connections";
import { it } from "@avazal/testing/effect-test";
import { HttpApp } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import { serveAgent } from "../src/agent/agent-listener";
import { STRANGER_REPLY } from "../src/agent/slack-agent-live";
import { makeRouter } from "../src/router";
import { Admin } from "./support/auth-tables";
import {
  API,
  Harness,
  SLACK_SIGNING_SECRET,
  workspaceSession,
} from "./support/harness";

const SOURCE = "src_live_agent";
const TEAM = "TLIVE";
const BOT = "UBOT";

interface SlackCall {
  readonly body: Record<string, string>;
  readonly method: string;
}

const calls: SlackCall[] = [];

const readBody = async (request: Request) => {
  const text = await request.text();
  return text.startsWith("{")
    ? JSON.parse(text)
    : Object.fromEntries(new URLSearchParams(text));
};

const slack = Bun.serve({
  port: 0,
  fetch: async (request) => {
    const method = new URL(request.url).pathname.split("/").at(-1) ?? "";
    const body = await readBody(request);
    calls.push({ method, body });
    return Response.json({
      ok: true,
      ts: `${Date.now() / 1000}`,
      channel:
        method === "conversations.info"
          ? { id: body.channel, is_im: true }
          : body.channel,
      user_id: BOT,
      bot_id: "BBOT",
      team_id: TEAM,
      messages: [],
      response_metadata: { next_cursor: "" },
    });
  },
});

process.env.AGENT_BUNDLE = `${import.meta.dir}/../.output/server/index.mjs`;
process.env.AGENT_PORT = "3019";
process.env.NODE_ENV = "production";
process.env.SLACK_API_URL = `http://127.0.0.1:${slack.port}/api`;

const slackTs = (millis: number) =>
  `${Math.floor(millis / 1000)}.${String(millis % 1000).padStart(6, "0")}`;

type Handler = (request: Request) => Promise<Response>;

const directMessage = (ledger: Handler, user: string, text: string) =>
  Effect.promise(() => {
    const now = Date.now();
    const ts = slackTs(now);
    const body = new TextEncoder().encode(
      JSON.stringify({
        team_id: TEAM,
        api_app_id: "ALIVE",
        type: "event_callback",
        event_id: `Ev${now}`,
        event_time: Math.floor(now / 1000),
        authorizations: [{ team_id: TEAM, user_id: BOT, is_bot: true }],
        event: {
          type: "message",
          channel_type: "im",
          channel: `D${user}`,
          user,
          team: TEAM,
          text,
          ts,
          event_ts: ts,
        },
      })
    );
    const timestamp = String(Math.floor(now / 1000));
    return ledger(
      new Request(`${API}/slack/events`, {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          "x-slack-signature": signBody(SLACK_SIGNING_SECRET, timestamp, body),
          "x-slack-request-timestamp": timestamp,
        },
      })
    );
  });

const postedTo = (channel: string) =>
  calls
    .filter(
      ({ method, body }) =>
        (method === "chat.postMessage" || method === "chat.update") &&
        body.channel === channel
    )
    .map(({ body }) => body.markdown_text ?? body.text ?? "")
    .filter((text) => text !== "")
    .at(-1);

const replyIn = (channel: string) =>
  Effect.promise(async () => {
    for (let second = 0; second < 180; second++) {
      const reply = postedTo(channel);
      if (reply !== undefined) {
        return reply;
      }
      await Bun.sleep(1000);
    }
    return "";
  });

const install = Effect.gen(function* () {
  const session = yield* workspaceSession("live-asker@ledger.test");
  const admin = yield* Admin;
  yield* Effect.promise(async () => {
    await admin.execute(
      sql`insert into ledger.sources (org_id, id, name, kind, created_by, granted_at, created_at, enabled) values (${session.orgId}, ${SOURCE}, 'Acme', 'slack', ${session.userId}, now(), now(), true)`
    );
    await admin.execute(
      sql`insert into ledger.slack_installs (org_id, source_id, workspace_key, api_app_id, team_id, is_enterprise_install, installed_by, installed_at) values (${session.orgId}, ${SOURCE}, ${TEAM}, 'ALIVE', ${TEAM}, false, ${session.userId}, now())`
    );
    await admin.execute(
      sql`insert into ledger.slack_connections (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, connected_at) values (${session.orgId}, ${SOURCE}, 'UASKER', ${session.userId}, 'per_live', decode('01', 'hex'), '{}', false, now())`
    );
  });
  yield* Effect.flatMap(SlackConnections, (connections) =>
    connections.connect(
      session.orgId,
      SOURCE,
      {
        bot: true,
        personId: "per_bot",
        scopes: ["chat:write"],
        slackUserId: BOT,
        userId: session.userId,
      },
      Redacted.make("xoxb-live")
    )
  ).pipe(Effect.provide(SlackConnectionsLive));
});

it.live(Harness, 300_000)("the Ledger agent on a real model", (it) => {
  it.effect(
    "answers a connected member's signed DM and refuses a stranger",
    () =>
      Effect.gen(function* () {
        yield* install;
        const ledger = HttpApp.toWebHandlerRuntime(
          yield* Effect.runtime<never>()
        )(yield* makeRouter);
        yield* serveAgent(ledger);

        const asked = yield* directMessage(
          ledger,
          "UASKER",
          "What needs me right now?"
        );
        expect(asked.status).toBe(202);
        const member = yield* replyIn("DUASKER");
        yield* directMessage(ledger, "USTRANGER", "What needs me right now?");
        const stranger = yield* replyIn("DUSTRANGER");
        console.log({
          member,
          stranger,
          slack: calls.map(({ method }) => method),
        });

        expect(member).not.toBe("");
        expect(member).not.toContain("couldn't recover");
        expect(stranger).toBe(STRANGER_REPLY);
      }).pipe(Effect.scoped)
  );
});
