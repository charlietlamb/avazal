import { Keyring } from "@avazal/crypto/keys/keyring";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { Headers } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option, Redacted } from "effect";
import { SlackAgent } from "../../src/agent/slack-agent";
import { DoorLive } from "../../src/intake/door";
import { EventsWriteLive } from "../../src/intake/events-write";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { IntakeRateLive } from "../../src/intake/intake-rate";
import { MapJob, MapJobLive } from "../../src/intake/map-job";
import { IntakeStoreLive } from "../../src/intake/store/intake-store-live";
import { SlackApiLive } from "../../src/sources/slack/api/slack-api-live";
import {
  SlackBudgetLive,
  SlackLimitsLive,
} from "../../src/sources/slack/api/slack-budget";
import type { AgentAsk } from "../../src/sources/slack/door/agent-asks";
import { SlackDoor } from "../../src/sources/slack/door/slack-door";
import { SlackOAuth } from "../../src/sources/slack/install/slack-oauth";
import { Shredder } from "../../src/sources/slack/purge/shredder";
import { SlackApp } from "../../src/sources/slack/slack-app";
import { SlackLive } from "../../src/sources/slack/slack-live";
import {
  type Actor,
  SlackActors,
} from "../../src/sources/slack/targets/choice";
import { SourceAdaptersLive } from "../../src/sources/source-adapters";
import { openBody } from "../../src/store/event-body";
import { EventStoreLive } from "../../src/store/event-store-live";
import { type FakeChannel, FakeSlackHttp, makeFakeSlack } from "./slack-fake";
import { SenderNamesTest } from "./test-senders";
import { execute, rows, withStore } from "./test-store";

const SIGNING_SECRET = "slack-signing-secret-for-tests";
export const RUN = Date.now().toString(36);
export const fake = makeFakeSlack();

export const PERSONAL = { bot: false, teamId: undefined } as const;

const encoder = new TextEncoder();

export const actors = new Map<string, Actor>();

const SlackActorsTest = Layer.succeed(SlackActors, {
  fromUser: (_org, user) =>
    Effect.succeed(Option.fromNullable(actors.get(user))),
});

const SlackApiTest = Layer.merge(
  SlackLimitsLive,
  SlackBudgetLive.pipe(
    Layer.provide(
      Layer.merge(
        SlackLimitsLive,
        SlackApiLive.pipe(Layer.provide(FakeSlackHttp(fake)))
      )
    )
  )
);

const SlackAppTest = Layer.succeed(SlackApp, {
  clientId: "client-id",
  clientSecret: Redacted.make("client-secret"),
  redirectUri: "https://ledger.test/slack/oauth/callback",
  signingSecrets: [Redacted.make(SIGNING_SECRET)],
});

const ShredderTest = Layer.effect(
  Shredder,
  Effect.map(Keyring, (keyring) => ({
    shred: (scope) => Effect.asVoid(keyring.destroy(scope)),
  }))
);

export const agentAsks: AgentAsk[] = [];

const SlackAgentTest = Layer.succeed(SlackAgent, {
  ask: (_delivery, _route, ask) => Effect.sync(() => agentAsks.push(ask)),
});

const IntakeStoreAndLimits = IntakeStoreLive.pipe(
  Layer.provideMerge(IntakeLimitsLive)
);

export const slackServices = Layer.mergeAll(
  SlackLive,
  DoorLive,
  MapJobLive,
  EventsWriteLive
).pipe(
  Layer.provideMerge(ShredderTest),
  Layer.provideMerge(SlackAgentTest),
  Layer.provideMerge(SlackAppTest),
  Layer.provideMerge(SlackActorsTest),
  Layer.provideMerge(SlackApiTest),
  Layer.provide(SenderNamesTest),
  Layer.provideMerge(IntakeRateLive),
  Layer.provideMerge(IntakeStoreAndLimits),
  Layer.provideMerge(SourceAdaptersLive),
  Layer.provideMerge(EventStoreLive)
);

export const slackLayer = withStore(slackServices);

export const signedSlack = (
  body: unknown,
  nowMillis: number,
  extra: Record<string, string> = {},
  secret = SIGNING_SECRET
) => {
  const bytes = encoder.encode(
    typeof body === "string" ? body : JSON.stringify(body)
  );
  const timestamp = String(Math.floor(nowMillis / 1000));
  return {
    body: bytes,
    headers: Headers.fromInput({
      "x-slack-signature": signBody(secret, timestamp, bytes),
      "x-slack-request-timestamp": timestamp,
      ...extra,
    }),
  };
};

const counter = { value: 0 };
export const uniqueId = (prefix: string) =>
  `${prefix}${RUN.toUpperCase()}${++counter.value}`;

export interface Workspace {
  readonly appId: string;
  readonly enterpriseId: string | undefined;
  readonly orgId: string;
  readonly slackUserId: string;
  readonly sourceId: string;
  readonly teamId: string;
  readonly userId: string;
}

export interface WorkspaceOptions {
  readonly appId?: string;
  readonly bot?: string;
  readonly enterpriseId?: string;
  readonly isEnterpriseInstall?: boolean;
  readonly orgWide?: boolean;
  readonly slackUserId?: string;
  readonly teamId?: string;
  readonly userId?: string;
}

export const installWorkspace = (
  orgId: string,
  options: WorkspaceOptions = {}
) =>
  Effect.gen(function* () {
    const oauth = yield* SlackOAuth;
    const teamId = options.teamId ?? uniqueId("T");
    const userId = options.userId ?? "usr_admin";
    const grant = {
      appId: options.appId ?? "A_LEDGER",
      userId: options.slackUserId ?? "UADMIN",
      ...(options.bot === undefined ? {} : { bot: options.bot }),
      ...(options.orgWide === true ? {} : { teamId }),
      token: `xoxp-${uniqueId("tok")}`,
      ...(options.enterpriseId === undefined
        ? {}
        : {
            enterpriseId: options.enterpriseId,
            isEnterpriseInstall: options.isEnterpriseInstall ?? false,
          }),
    };
    const code = uniqueId("code");
    fake.grants.set(code, grant);
    const url = yield* oauth.start(orgId, userId, {
      bot: options.bot !== undefined,
      teamId: undefined,
    });
    const state = new URL(url).searchParams.get("state") ?? "";
    const installed = yield* oauth.callback({ code, state, orgId, userId });
    return {
      orgId,
      sourceId: installed.sourceId,
      teamId,
      appId: grant.appId,
      slackUserId: options.bot ?? grant.userId,
      userId,
      enterpriseId: options.enterpriseId,
    } satisfies Workspace;
  });

export const slackChannel = (
  id: string,
  options: Partial<Omit<FakeChannel, "id">> = {}
) =>
  fake.channels.set(id, {
    id,
    name: options.name ?? id.toLowerCase(),
    topic: options.topic ?? "",
    isPrivate: options.isPrivate ?? false,
    members: options.members ?? ["UADMIN"],
    ...(options.isExtShared === undefined
      ? {}
      : { isExtShared: options.isExtShared }),
    ...(options.isArchived === undefined
      ? {}
      : { isArchived: options.isArchived }),
    ...(options.messages === undefined ? {} : { messages: options.messages }),
  });

export const chooseChannel = (
  workspace: Workspace,
  channel: string,
  options: {
    readonly name?: string;
    readonly restricted?: boolean;
    readonly topic?: string;
  } = {}
) =>
  execute(sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
    values (${workspace.orgId}, ${workspace.sourceId}, ${channel}, 'recording', ${workspace.userId}, now())`).pipe(
    Effect.zipRight(
      execute(sql`insert into ledger.slack_channels (org_id, source_id, channel_id, team_id, name, topic, restricted)
        values (${workspace.orgId}, ${workspace.sourceId}, ${channel}, ${workspace.teamId}, ${options.name ?? "general"}, ${options.topic ?? ""}, ${options.restricted ?? false})`)
    ),
    Effect.zipRight(
      execute(sql`insert into ledger.slack_memberships (org_id, source_id, channel_id, slack_user_id)
        values (${workspace.orgId}, ${workspace.sourceId}, ${channel}, ${workspace.slackUserId})`)
    )
  );

export const envelope = (
  workspace: Workspace,
  event: object,
  id: string,
  eventTimeSeconds: number
) => ({
  type: "event_callback",
  api_app_id: workspace.appId,
  team_id: workspace.teamId,
  ...(workspace.enterpriseId === undefined
    ? {}
    : { enterprise_id: workspace.enterpriseId }),
  event_id: id,
  event_time: eventTimeSeconds,
  authorizations: [{ user_id: workspace.slackUserId, is_bot: false }],
  event,
});

export const deliver = (
  workspace: Workspace,
  event: object,
  options: {
    readonly id?: string;
    readonly retry?: number;
    readonly nowMillis: number;
    readonly eventTime?: number;
  }
) =>
  Effect.flatMap(SlackDoor, (door) =>
    door.events(
      signedSlack(
        envelope(
          workspace,
          event,
          options.id ?? uniqueId("Ev"),
          options.eventTime ?? Math.floor(options.nowMillis / 1000)
        ),
        options.nowMillis,
        options.retry === undefined
          ? {}
          : { "x-slack-retry-num": String(options.retry) }
      )
    )
  );

export const drain = Effect.flatMap(MapJob, (job) => job.runOnce);

export const eventRows = (org: string) =>
  rows<{
    logical_id: string;
    type: string;
    subject: string;
    actor: string | null;
  }>(
    sql`select logical_id, type, subject, actor from ledger.events where org_id = ${org} order by seq`
  );

export const deliveryRows = (org: string) =>
  rows<{ state: string; reason: string | null; payload: Uint8Array | null }>(
    sql`select state, reason, payload from ledger.deliveries where org_id = ${org} order by received_at`
  );

export const bodyOf = (org: string, logicalSuffix: string) =>
  Effect.gen(function* () {
    const [row] = yield* rows<{ id: string; body: Uint8Array }>(
      sql`select id, body from ledger.events where org_id = ${org} and logical_id like ${`%${logicalSuffix}`}`
    );
    return Option.getOrThrow(
      yield* openBody(org, row?.id ?? "", row?.body ?? new Uint8Array())
    );
  });

export const readableCount = (org: string) =>
  Effect.gen(function* () {
    const stored = yield* rows<{ id: string; body: Uint8Array }>(
      sql`select id, body from ledger.events where org_id = ${org}`
    );
    const opened = yield* Effect.forEach(stored, (row) =>
      openBody(org, row.id, row.body)
    );
    return opened.filter(Option.isSome).length;
  });

export const channelRow = (org: string, channel: string) =>
  rows<{ state: string; pause_reason: string | null; generation: number }>(
    sql`select t.state, c.pause_reason, t.generation from ledger.source_targets t join ledger.slack_channels c on c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target where t.org_id = ${org} and t.target = ${channel}`
  ).pipe(Effect.map((found) => found[0]));

export const slackTs = (nowMillis: number, index: number) =>
  `${Math.floor(nowMillis / 1000) - 600}.${String(index).padStart(6, "0")}`;

export const message = (
  channel: string,
  ts: string,
  text: string,
  extra: Record<string, unknown> = {}
) => ({
  type: "message",
  channel,
  channel_type: "channel",
  ts,
  user: "UAUTHOR",
  text,
  event_ts: ts,
  ...extra,
});
