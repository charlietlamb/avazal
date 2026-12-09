import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import {
  SlackConnections,
  SlackConnectionsLive,
} from "@avazal/ledger/sources/slack/store/slack-connections";
import { HttpApp } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import { serveAgent } from "../../src/agent/agent-listener";
import { makeRouter } from "../../src/router";
import { Admin } from "./auth-tables";
import { workspaceSession } from "./harness";
import { API, SLACK_SIGNING_SECRET } from "./harness-config";

export const TEAM = "TLIVE";
export const BOT = "UBOT";
export const ASKER = "UASKER";
export const ASKER_ZONE = "Asia/Tokyo";
const SOURCE = "src_live_agent";

interface SlackCall {
  readonly body: Record<string, string>;
  readonly method: string;
}

export const slackCalls: SlackCall[] = [];

const readBody = async (request: Request) => {
  const text = await request.text();
  return text.startsWith("{")
    ? JSON.parse(text)
    : Object.fromEntries(new URLSearchParams(text));
};

const channelFor = (method: string, body: Record<string, string>) => {
  if (method === "conversations.info") {
    return { id: body.channel, is_im: true };
  }
  return method === "conversations.open"
    ? { id: `D${body.users}` }
    : body.channel;
};

const slack = Bun.serve({
  port: 0,
  fetch: async (request) => {
    const method = new URL(request.url).pathname.split("/").at(-1) ?? "";
    const body = await readBody(request);
    slackCalls.push({ method, body });
    return Response.json({
      ok: true,
      ts: `${Date.now() / 1000}`,
      channel: channelFor(method, body),
      user: { tz: ASKER_ZONE, profile: {} },
      user_id: BOT,
      bot_id: "BBOT",
      team_id: TEAM,
      messages: [],
      response_metadata: { next_cursor: "" },
    });
  },
});

export const useAgent = (bundle: string) =>
  Object.assign(process.env, {
    AGENT_BUNDLE: bundle,
    AGENT_PORT: "3019",
    AGENT_RUNNER: `${import.meta.dir}/ledger-eve-process.ts`,
    NODE_ENV: "production",
    SLACK_API_URL: `http://127.0.0.1:${slack.port}/api`,
  });

const slackTs = (millis: number) =>
  `${Math.floor(millis / 1000)}.${String(millis % 1000).padStart(6, "0")}`;

type Handler = (request: Request) => Promise<Response>;

export const serveLedger = Effect.gen(function* () {
  const ledger = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<never>())(
    yield* makeRouter
  );
  yield* serveAgent;
  return ledger;
});

export const deliverEvent = (
  ledger: Handler,
  event: Record<string, unknown>,
  headers: Record<string, string> = {}
) =>
  Effect.promise(() => {
    const now = Date.now();
    const ts = slackTs(now);
    const body = new TextEncoder().encode(
      JSON.stringify({
        team_id: TEAM,
        api_app_id: "ALIVE",
        type: "event_callback",
        event_id: `Ev${now}${Math.random()}`,
        event_time: Math.floor(now / 1000),
        authorizations: [{ team_id: TEAM, user_id: BOT, is_bot: true }],
        event: { team: TEAM, ts, event_ts: ts, ...event },
      })
    );
    const timestamp = String(Math.floor(now / 1000));
    return ledger(
      new Request(`${API}/slack/events`, {
        method: "POST",
        body,
        headers: {
          ...headers,
          "content-type": "application/json",
          "x-slack-signature": signBody(SLACK_SIGNING_SECRET, timestamp, body),
          "x-slack-request-timestamp": timestamp,
        },
      })
    );
  });

export const directMessage = (ledger: Handler, user: string, text: string) =>
  deliverEvent(ledger, {
    type: "message",
    channel_type: "im",
    channel: `D${user}`,
    user,
    text,
  });

export const mention = (
  ledger: Handler,
  user: string,
  text: string,
  fields: Record<string, unknown> = {}
) =>
  deliverEvent(ledger, {
    type: "app_mention",
    channel: "CPUBLIC",
    user,
    text: `<@${BOT}> ${text}`,
    ...fields,
  });

export const postedTo = (channel: string, from = 0) =>
  slackCalls
    .slice(from)
    .filter(
      ({ method, body }) =>
        (method === "chat.postMessage" || method === "chat.update") &&
        body.channel === channel
    )
    .map(({ body }) => body.markdown_text ?? body.text ?? "")
    .filter((text) => text !== "")
    .at(-1);

export const waitFor = <A>(read: () => A | undefined, seconds: number) =>
  Effect.promise(async () => {
    for (let second = 0; second < seconds * 10; second++) {
      const found = read();
      if (found !== undefined) {
        return found;
      }
      await Bun.sleep(100);
    }
    return;
  });

export const installSlack = Effect.gen(function* () {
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
      sql`insert into ledger.slack_connections (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, connected_at) values (${session.orgId}, ${SOURCE}, ${ASKER}, ${session.userId}, 'per_live', decode('01', 'hex'), '{}', false, now())`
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
