import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentOAuthState } from "@avazal/db/schema";
import { vendorSetting } from "@avazal/harnesses/harness-config";
import { type HarnessError, rejected } from "@avazal/harnesses/harness-error";
import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import type { OAuthSecret } from "@avazal/harnesses/schema/secret";
import { Provider } from "@avazal/schema/agents/connections/access";
import type { AuthorizeInput } from "@avazal/schema/agents/connections/connection";
import { PROVIDERS } from "@avazal/schema/agents/connections/providers";
import { OAuthUnsupported } from "@avazal/schema/agents/runs/errors";
import type { Member } from "@avazal/schema/principal";
import { HttpClient } from "@effect/platform";
import { and, eq, gt, lte } from "drizzle-orm";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  type Redacted,
  Schema,
} from "effect";
import {
  discover,
  exchangeCode,
  type Granted,
  type OAuthGrantRevoked,
  refreshGrant,
  register,
} from "../connections/oauth-server";
import { pkce } from "../connections/pkce";
import { SealedOAuthStates } from "./sealed-rows";

const STATE_TTL = Duration.minutes(10);

interface Grant extends Granted {
  readonly provider: Provider;
  readonly shared: boolean;
}

export interface OAuthFlowsShape {
  readonly begin: (
    member: Member,
    input: AuthorizeInput,
    redirectUri: string
  ) => Effect.Effect<
    { readonly url: string },
    OAuthUnsupported | AgentRejected
  >;
  readonly exchange: (
    member: Member,
    state: string,
    code: Redacted.Redacted<string>
  ) => Effect.Effect<Grant, AgentRejected>;
  readonly refresh: (
    provider: Provider,
    secret: OAuthSecret
  ) => Effect.Effect<OAuthSecret, HarnessError | OAuthGrantRevoked>;
}

export class OAuthFlows extends Context.Tag("@avazal/agents/OAuthFlows")<
  OAuthFlows,
  OAuthFlowsShape
>() {}

const settingOf = (provider: Provider, name: string) =>
  `${provider.toUpperCase()}_OAUTH_${name}`;

const oauthOf = (provider: Provider) =>
  Effect.gen(function* () {
    const info = PROVIDERS[provider].oauth;
    if (info === undefined) {
      return yield* new OAuthUnsupported({
        message: `${PROVIDERS[provider].name} has no sign-in. Paste a key instead.`,
      });
    }
    const resource = yield* vendorSetting(
      settingOf(provider, "RESOURCE"),
      info.resource
    );
    return { resource, scopes: info.scopes };
  });

const expired = (provider: Provider) =>
  new AgentRejected({
    reason: "rejected",
    message: `That ${PROVIDERS[provider].name} sign-in expired. Connect again.`,
  });

const decodeProvider = Schema.decodeUnknownSync(Provider);

export const OAuthFlowsLive = Layer.effect(
  OAuthFlows,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const http = yield* HttpClient.HttpClient;
    const withHttp = Effect.provideService(HttpClient.HttpClient, http);

    const serverOf = (provider: Provider) =>
      oauthOf(provider).pipe(
        Effect.orDie,
        Effect.flatMap(({ resource }) => discover(resource)),
        withHttp
      );

    const clientOf = (
      provider: Provider,
      server: Effect.Effect.Success<ReturnType<typeof serverOf>>,
      redirectUri: string,
      scopes: readonly string[]
    ) =>
      Config.option(Config.string(settingOf(provider, "CLIENT_ID"))).pipe(
        Effect.orDie,
        Effect.flatMap(
          Option.match({
            onSome: Effect.succeed,
            onNone: () => withHttp(register(server, redirectUri, scopes)),
          })
        )
      );

    const begin = Effect.fn("OAuthFlows.begin")(function* (
      member: Member,
      { provider, shared }: AuthorizeInput,
      redirectUri: string
    ) {
      const { scopes } = yield* oauthOf(provider);
      const server = yield* Effect.mapError(serverOf(provider), rejected);
      const clientId = yield* Effect.mapError(
        clientOf(provider, server, redirectUri, scopes),
        rejected
      );
      const { state, verifier, challenge } = yield* pkce;
      const now = yield* Clock.currentTimeMillis;
      yield* Effect.promise(() =>
        db
          .delete(agentOAuthState)
          .where(lte(agentOAuthState.expiresAt, new Date(now)))
      );
      const rows = yield* sealed.seal(SealedOAuthStates, [
        {
          id: state,
          organizationId: member.organizationId,
          userId: member.userId,
          provider,
          clientId,
          redirectUri,
          shared,
          verifier,
          expiresAt: new Date(now + Duration.toMillis(STATE_TTL)),
        },
      ]);
      yield* Effect.promise(() => db.insert(agentOAuthState).values(rows));
      const url = new URL(server.authorizationEndpoint);
      url.search = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: scopes.join(" "),
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
        resource: server.resource,
      }).toString();
      return { url: url.href };
    });

    const exchange = Effect.fn("OAuthFlows.exchange")(function* (
      member: Member,
      state: string,
      code: Redacted.Redacted<string>
    ) {
      const now = yield* Clock.currentTimeMillis;
      const taken = yield* Effect.promise(() =>
        db
          .delete(agentOAuthState)
          .where(
            and(
              eq(agentOAuthState.id, state),
              eq(agentOAuthState.organizationId, member.organizationId),
              eq(agentOAuthState.userId, member.userId),
              gt(agentOAuthState.expiresAt, new Date(now))
            )
          )
          .returning()
      );
      const [row] = yield* sealed.open(SealedOAuthStates, taken);
      if (row === undefined) {
        return yield* new AgentRejected({
          reason: "rejected",
          message: "That sign-in link expired. Connect again.",
        });
      }
      const provider = decodeProvider(row.provider);
      const server = yield* Effect.mapError(serverOf(provider), rejected);
      const granted = yield* exchangeCode(server, {
        clientId: row.clientId,
        code,
        redirectUri: row.redirectUri,
        verifier: row.verifier,
      }).pipe(
        withHttp,
        Effect.catchTag("OAuthGrantRevoked", () =>
          Effect.fail(expired(provider))
        ),
        Effect.catchTag("HarnessError", (error) => Effect.fail(rejected(error)))
      );
      return { ...granted, provider, shared: row.shared };
    });

    return OAuthFlows.of({
      begin,
      exchange,
      refresh: (provider, secret) =>
        serverOf(provider).pipe(
          Effect.flatMap((server) => withHttp(refreshGrant(server, secret))),
          Effect.withSpan("OAuthFlows.refresh", { attributes: { provider } })
        ),
    });
  })
);
