import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { slackApiUrl } from "@avazal/config";
import {
  AGENT_ALIVE_ROUTE,
  AGENT_CANCEL_ROUTE,
  AGENT_HOST_ROUTE,
  AGENT_TURN_ROUTE,
  type AgentCalls,
  type AgentReply,
  HANDOFF_HEADER,
  handedOff,
} from "@avazal/ledger/agent/agent-host";
import {
  AgentTurn,
  AgentTurnFailed,
  AgentTurnOff,
  AgentTurnReply,
} from "@avazal/ledger/agent/agent-turn";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import { SentLog } from "@avazal/ledger/sent/sent-log";
import { SlackApi } from "@avazal/ledger/sources/slack/api/slack-api";
import {
  chatGetPermalink,
  usersInfo,
} from "@avazal/ledger/sources/slack/api/slack-methods";
import { readSlackMember } from "@avazal/ledger/sources/slack/store/connection-repository";
import { readInstallByWorkspace } from "@avazal/ledger/sources/slack/store/install-repository";
import { SlackConnections } from "@avazal/ledger/sources/slack/store/slack-connections";
import { withPermalinks } from "@avazal/ledger/triggers/slack-permalink";
import {
  Config,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Runtime,
  Schema,
} from "effect";
import {
  AGENT_DEADLINES,
  type EveSignal,
  superviseEve,
  type Watched,
} from "./eve-watch";

type Handler = (request: Request) => Promise<Response>;

type SlackCallback = Readonly<Record<string, unknown>>;

const SLACK_ROUTE = "/eve/v1/slack";
const DEFAULT_ZONE = "UTC";
const ALIVE_TIMEOUT_MS = 1000;
const CHILD_POOL_MAX = 5;

export interface EveShape {
  readonly fetch: Handler;
  readonly host: Handler;
  readonly slack: (callback: SlackCallback) => Effect.Effect<Response>;
  readonly turn: (typeof AgentTurn.Service)["run"];
}

const decodeTurnReply = Schema.decodeUnknown(AgentTurnReply);

export class Eve extends Context.Tag("@avazal/ledger-api/Eve")<
  Eve,
  Option.Option<EveShape>
>() {}

const EveConfig = Config.all({
  bundle: Config.nonEmptyString("AGENT_BUNDLE"),
  anthropicKey: Config.redacted("ANTHROPIC_API_KEY"),
  databaseUrl: Config.redacted("AGENT_DATABASE_URL"),
  runner: Config.nonEmptyString("AGENT_RUNNER").pipe(
    Config.withDefault(
      fileURLToPath(new URL("./eve-process.ts", import.meta.url))
    )
  ),
  turn: Config.duration("AGENT_TURN_DEADLINE").pipe(
    Config.withDefault(AGENT_DEADLINES.turn)
  ),
});

type EveInputs = Config.Config.Success<typeof EveConfig>;

const start = ({
  bundle,
  anthropicKey,
  databaseUrl,
  runner,
  turn,
}: EveInputs) =>
  Effect.gen(function* () {
    const connections = yield* SlackConnections;
    const db = yield* LedgerDatabase;
    const api = yield* SlackApi;
    const sentLog = yield* SentLog;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const handoff = randomBytes(32).toString("base64url");

    const botOf = (teamId: string | undefined) =>
      Effect.gen(function* () {
        const team = yield* Effect.fromNullable(teamId);
        const install = yield* Effect.flatten(readInstallByWorkspace(db, team));
        const bot = yield* Effect.flatten(
          connections.holder(install.org_id, install.source_id, { bot: true })
        );
        return { sourceId: install.source_id, token: bot.token };
      });

    const timeZone = (teamId: string, userId: string) =>
      botOf(teamId).pipe(
        Effect.flatMap(({ sourceId, token }) =>
          usersInfo(sourceId, token, userId)
        ),
        Effect.provideService(SlackApi, api),
        Effect.map(({ timeZone: zone }) => zone ?? DEFAULT_ZONE),
        Effect.orElseSucceed(() => DEFAULT_ZONE),
        Effect.withSpan("Eve.timeZone")
      );

    const permalinks = (teamId: string, text: string) =>
      withPermalinks(text, (channel, messageTs) =>
        botOf(teamId).pipe(
          Effect.flatMap(({ sourceId, token }) =>
            chatGetPermalink(sourceId, token, channel, messageTs)
          ),
          Effect.provideService(SlackApi, api),
          Effect.orElseSucceed(() => Option.none<string>())
        )
      ).pipe(Effect.withSpan("Eve.permalinks"));

    const recordReply = ({
      teamId,
      userId,
      channel,
      threadTs,
      text,
      reason,
    }: AgentReply) =>
      Effect.gen(function* () {
        const install = yield* Effect.flatten(
          readInstallByWorkspace(db, teamId)
        );
        const member =
          userId === undefined
            ? Option.none()
            : yield* readSlackMember(db, teamId, userId);
        yield* sentLog.record({
          orgId: install.org_id,
          sourceId: install.source_id,
          personId: Option.getOrUndefined(
            Option.map(member, ({ user_id }) => personOf(user_id))
          ),
          reason,
          channel,
          threadTs,
          text,
        });
      }).pipe(Effect.ignore, Effect.withSpan("Eve.recordReply"));

    const calls: AgentCalls = {
      botToken: (teamId) =>
        run(
          botOf(teamId).pipe(
            Effect.map(({ token }) => Redacted.value(token)),
            Effect.withSpan("Eve.botToken")
          )
        ),
      permalinks: (teamId, text) => run(permalinks(teamId, text)),
      sent: (reply) => run(recordReply(reply)),
      timeZone: (teamId, userId) => run(timeZone(teamId, userId)),
    };
    const host: Handler = async (request) => {
      const method = new URL(request.url).pathname.slice(
        AGENT_HOST_ROUTE.length + 1
      );
      if (!(handedOff(handoff, request) && Object.hasOwn(calls, method))) {
        return new Response(null, { status: 403 });
      }
      const args = (await request.json()) as never[];
      const value = await (
        calls[method as keyof AgentCalls] as (
          ...given: never[]
        ) => Promise<unknown>
      )(...args);
      return Response.json({ value: value ?? null });
    };

    const env = {
      ...process.env,
      AGENT_BUNDLE: bundle,
      AGENT_HANDOFF: handoff,
      LEDGER_DATABASE_POOL_MAX: String(CHILD_POOL_MAX),
      ANTHROPIC_API_KEY: Redacted.value(anthropicKey),
      LEDGER_SLACK_API_URL: yield* slackApiUrl,
      WORKFLOW_POSTGRES_URL: Redacted.value(databaseUrl),
    };

    const post = (
      origin: string,
      path: string,
      body: unknown,
      signal?: AbortSignal
    ) =>
      globalThis.fetch(
        new Request(`${origin}${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [HANDOFF_HEADER]: handoff,
          },
          body: JSON.stringify(body),
          ...(signal === undefined ? {} : { signal }),
        })
      );

    const origin = yield* superviseEve(
      {
        spawn: (heard) =>
          Bun.spawn([process.execPath, runner], {
            env,
            stdout: "inherit",
            stderr: "inherit",
            serialization: "json",
            ipc: (signal: EveSignal, child) => heard(signal, child),
          }),
        alive: (at) =>
          globalThis
            .fetch(`${at}${AGENT_ALIVE_ROUTE}`, {
              signal: AbortSignal.timeout(ALIVE_TIMEOUT_MS),
            })
            .then((response) => response.json() as Promise<Watched[]>),
        cancel: (at, runId) =>
          post(at, `${AGENT_CANCEL_ROUTE}/${encodeURIComponent(runId)}`, {}),
      },
      { ...AGENT_DEADLINES, turn }
    );

    const starting = () => new Response(null, { status: 503 });

    const fetch: Handler = async (request) => {
      const at = await run(origin);
      const url = new URL(request.url);
      return Option.isNone(at)
        ? starting()
        : globalThis
            .fetch(
              new Request(`${at.value}${url.pathname}${url.search}`, request)
            )
            .catch(() => new Response(null, { status: 502 }));
    };

    const handOff = async (
      path: string,
      body: unknown,
      signal?: AbortSignal
    ) => {
      const at = await run(origin);
      return Option.isNone(at)
        ? starting()
        : post(at.value, path, body, signal);
    };

    return Option.some<EveShape>({
      fetch,
      host,
      slack: (callback) =>
        Effect.tryPromise(() => handOff(SLACK_ROUTE, callback)).pipe(
          Effect.orElseSucceed(() => new Response(null, { status: 503 })),
          Effect.withSpan("Eve.slack")
        ),
      turn: (address, message, asker) =>
        Effect.tryPromise(async (signal) => {
          const response = await handOff(
            `${AGENT_TURN_ROUTE}/${encodeURIComponent(address)}`,
            { message, asker },
            signal
          );
          if (!response.ok) {
            throw new Error(`agent turn returned ${response.status}`);
          }
          return response.json();
        }).pipe(
          Effect.flatMap(decodeTurnReply),
          Effect.mapError(
            (error) => new AgentTurnFailed({ reason: String(error) })
          ),
          Effect.withSpan("Eve.turn")
        ),
    });
  });

export const EveLive = Layer.scoped(
  Eve,
  Effect.flatMap(Config.option(EveConfig), (inputs) =>
    Option.match(inputs, {
      onNone: () =>
        Effect.as(
          Effect.logInfo(
            "ledger agent is off: it needs LEDGER_AGENT_BUNDLE, ANTHROPIC_API_KEY and LEDGER_AGENT_DATABASE_URL"
          ),
          Option.none<EveShape>()
        ),
      onSome: start,
    })
  )
);

export const AgentTurnLive = Layer.unwrapEffect(
  Effect.map(
    Eve,
    Option.match({
      onNone: () => AgentTurnOff,
      onSome: ({ turn }) => Layer.succeed(AgentTurn, { run: turn }),
    })
  )
);
