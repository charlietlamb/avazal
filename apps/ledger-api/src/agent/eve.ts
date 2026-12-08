import { randomBytes, timingSafeEqual } from "node:crypto";
import { slackApiUrl } from "@avazal/config";
import { AgentAskers } from "@avazal/ledger/agent/agent-askers";
import { AGENT_ORIGIN, setAgentHost } from "@avazal/ledger/agent/agent-host";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import type { RawDelivery } from "@avazal/ledger/intake/schemes/scheme";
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
} from "effect";

type Handler = (request: Request) => Promise<Response>;

const SLACK_ROUTE = "/eve/v1/slack";
const HANDOFF_HEADER = "x-avazal-handoff";

export interface EveShape {
  readonly fetch: Handler;
  readonly slack: (delivery: RawDelivery) => Effect.Effect<Response>;
}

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
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const handoff = Buffer.from(randomBytes(32).toString("base64url"));

    const botToken = (teamId: string | undefined) =>
      Effect.gen(function* () {
        const team = yield* Effect.fromNullable(teamId);
        const install = yield* Effect.flatten(readInstallByWorkspace(db, team));
        const bot = yield* Effect.flatten(
          connections.holder(install.org_id, install.source_id, { bot: true })
        );
        return Redacted.value(bot.token);
      }).pipe(Effect.withSpan("Eve.botToken"));

    setAgentHost({
      askerToken: (teamId, userId) => run(askers.issue({ teamId, userId })),
      botToken: (teamId) => run(botToken(teamId)),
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

    return Option.some<EveShape>({
      fetch,
      slack: (delivery) =>
        Effect.promise(() =>
          fetch(
            new Request(`${AGENT_ORIGIN}${SLACK_ROUTE}`, {
              method: "POST",
              headers: {
                ...delivery.headers,
                [HANDOFF_HEADER]: handoff.toString(),
              },
              body: new Uint8Array(delivery.body),
            })
          )
        ).pipe(Effect.withSpan("Eve.slack")),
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
