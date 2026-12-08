import { randomBytes, timingSafeEqual } from "node:crypto";
import { slackApiUrl } from "@avazal/config";
import { AgentAskers } from "@avazal/ledger/agent/agent-askers";
import {
  AGENT_ORIGIN,
  AGENT_TURN_ROUTE,
  type AgentReply,
  setAgentHost,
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
import { usersInfo } from "@avazal/ledger/sources/slack/api/slack-methods";
import { readSlackMember } from "@avazal/ledger/sources/slack/store/connection-repository";
import { readInstallByWorkspace } from "@avazal/ledger/sources/slack/store/install-repository";
import { SlackConnections } from "@avazal/ledger/sources/slack/store/slack-connections";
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

type Handler = (request: Request) => Promise<Response>;

type SlackCallback = Readonly<Record<string, unknown>>;

const SLACK_ROUTE = "/eve/v1/slack";
const HANDOFF_HEADER = "x-avazal-handoff";
const DEFAULT_ZONE = "UTC";

export interface EveShape {
  readonly fetch: Handler;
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
});

type EveInputs = Config.Config.Success<typeof EveConfig>;

const sameSecret = (expected: Buffer, given: string | null) => {
  const actual = Buffer.from(given ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const start = ({ bundle, anthropicKey, databaseUrl }: EveInputs) =>
  Effect.gen(function* () {
    const askers = yield* AgentAskers;
    const connections = yield* SlackConnections;
    const db = yield* LedgerDatabase;
    const api = yield* SlackApi;
    const sentLog = yield* SentLog;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const handoff = Buffer.from(randomBytes(32).toString("base64url"));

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

    setAgentHost({
      askerToken: (teamId, userId) => run(askers.issue({ teamId, userId })),
      botToken: (teamId) =>
        run(
          botOf(teamId).pipe(
            Effect.map(({ token }) => Redacted.value(token)),
            Effect.withSpan("Eve.botToken")
          )
        ),
      sent: (reply) => run(recordReply(reply)),
      timeZone: (teamId, userId) => run(timeZone(teamId, userId)),
      verify: (request) =>
        sameSecret(handoff, request.headers.get(HANDOFF_HEADER)),
    });
    Object.assign(process.env, {
      ANTHROPIC_API_KEY: Redacted.value(anthropicKey),
      LEDGER_SLACK_API_URL: yield* slackApiUrl,
      WORKFLOW_LOCAL_BASE_URL: AGENT_ORIGIN,
      WORKFLOW_POSTGRES_URL: Redacted.value(databaseUrl),
    });

    const { default: app } = yield* Effect.promise(
      () => import(bundle) as Promise<{ default: { fetch: Handler } }>
    );
    const fetch: Handler = (request) => app.fetch(request);

    const handOff = (path: string, body: unknown, signal?: AbortSignal) =>
      fetch(
        new Request(`${AGENT_ORIGIN}${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [HANDOFF_HEADER]: handoff.toString(),
          },
          body: JSON.stringify(body),
          ...(signal === undefined ? {} : { signal }),
        })
      );

    return Option.some<EveShape>({
      fetch,
      slack: (callback) =>
        Effect.promise(() => handOff(SLACK_ROUTE, callback)).pipe(
          Effect.withSpan("Eve.slack")
        ),
      turn: (address, message) =>
        Effect.tryPromise(async (signal) => {
          const response = await handOff(
            `${AGENT_TURN_ROUTE}/${encodeURIComponent(address)}`,
            { message },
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

export const EveLive = Layer.effect(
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
