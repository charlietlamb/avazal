import { Database } from "@avazal/db/client";
import {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@avazal/db/schema";
import type { AgentApp, AgentAppId } from "@avazal/schema/agents/agent-apps";
import {
  AgentScope,
  type AgentScopes,
} from "@avazal/schema/agents/agent-scopes";
import {
  AgentId,
  type Member,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { OAUTH_ACCESS_TOKEN_PREFIX } from "@avazal/schema/public/oauth";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { AuthConfig } from "../config";
import { hasAllowedAudience, hashToken } from "../oauth/opaque-token";
import { audiencesOf, publicOrigins } from "../oauth/resource-config";
import type { VerifiedKey } from "./agent-credentials";

export interface OAuthGrantsShape {
  readonly list: (member: Member) => Effect.Effect<readonly AgentApp[]>;
  readonly revoke: (
    member: Member,
    appId: AgentAppId
  ) => Effect.Effect<boolean>;
  readonly verify: (token: string) => Effect.Effect<Option.Option<VerifiedKey>>;
}

export class OAuthGrants extends Context.Tag("@avazal/auth/OAuthGrants")<
  OAuthGrants,
  OAuthGrantsShape
>() {}

const GrantRow = Schema.Struct({
  userId: UserId,
  organizationId: OrganizationId,
  appId: AgentId,
  name: Schema.NullOr(Schema.String),
  scopes: Schema.Array(Schema.String),
});
const decodeGrant = Schema.decodeUnknownOption(GrantRow);

const isAgentScope = Schema.is(AgentScope);

const agentScopes = (scopes: readonly string[]): Option.Option<AgentScopes> => {
  const kept = scopes.filter(isAgentScope);
  return Arr.isNonEmptyReadonlyArray(kept) ? Option.some(kept) : Option.none();
};

const consentMatches = and(
  eq(oauthConsent.clientId, oauthAccessToken.clientId),
  eq(oauthConsent.userId, oauthAccessToken.userId),
  eq(oauthConsent.referenceId, oauthAccessToken.referenceId)
);

const enabled = sql`${oauthClient.disabled} IS NOT TRUE`;

const grantedTo = (
  table: typeof oauthAccessToken | typeof oauthRefreshToken,
  clientId: string,
  member: Member
) =>
  and(
    eq(table.clientId, clientId),
    eq(table.userId, member.userId),
    eq(table.referenceId, member.organizationId)
  );

export const OAuthGrantsLive = Layer.effect(
  OAuthGrants,
  Effect.gen(function* () {
    const db = yield* Database;
    const { url } = yield* AuthConfig;
    const origins = yield* publicOrigins;
    const audiences = audiencesOf(origins, url);

    const verify = Effect.fn("OAuthGrants.verify")(function* (token: string) {
      const opaque = token.slice(OAUTH_ACCESS_TOKEN_PREFIX.length);
      if (
        !(
          token.startsWith(OAUTH_ACCESS_TOKEN_PREFIX) &&
          hasAllowedAudience(opaque, audiences, origins.allowLegacyTokens)
        )
      ) {
        return Option.none();
      }
      const now = new Date(yield* Clock.currentTimeMillis);
      const [row] = yield* Effect.promise(() =>
        db
          .select({
            userId: oauthAccessToken.userId,
            organizationId: oauthAccessToken.referenceId,
            appId: oauthConsent.id,
            name: oauthClient.name,
            scopes: oauthAccessToken.scopes,
          })
          .from(oauthAccessToken)
          .innerJoin(
            oauthClient,
            eq(oauthClient.clientId, oauthAccessToken.clientId)
          )
          .innerJoin(oauthConsent, consentMatches)
          .where(
            and(
              eq(oauthAccessToken.token, hashToken(opaque)),
              gt(oauthAccessToken.expiresAt, now),
              enabled
            )
          )
          .limit(1)
      );
      return Option.flatMap(decodeGrant(row), (grant) =>
        Option.map(
          agentScopes(grant.scopes),
          (scopes): VerifiedKey => ({
            userId: grant.userId,
            organizationId: grant.organizationId,
            runId: Option.none(),
            agent: {
              agentId: grant.appId,
              credential: "oauth",
              name: grant.name ?? "",
              scopes,
            },
          })
        )
      );
    });

    const list = Effect.fn("OAuthGrants.list")(function* (member: Member) {
      const rows = yield* Effect.promise(() =>
        db
          .select({
            id: oauthConsent.id,
            name: oauthClient.name,
            uri: oauthClient.uri,
            scopes: oauthConsent.scopes,
            connectedAt: oauthConsent.createdAt,
          })
          .from(oauthConsent)
          .innerJoin(
            oauthClient,
            eq(oauthClient.clientId, oauthConsent.clientId)
          )
          .where(
            and(
              eq(oauthConsent.userId, member.userId),
              eq(oauthConsent.referenceId, member.organizationId),
              enabled
            )
          )
          .orderBy(desc(oauthConsent.createdAt))
      );
      return rows.flatMap((row) =>
        Option.match(agentScopes(row.scopes), {
          onNone: () => [],
          onSome: (scopes): AgentApp[] => [
            {
              id: row.id as AgentAppId,
              name: row.name ?? "Unnamed app",
              uri: row.uri,
              scopes,
              connectedAt: row.connectedAt ?? new Date(0),
            },
          ],
        })
      );
    });

    const revoke = Effect.fn("OAuthGrants.revoke")(
      function* (member: Member, appId: AgentAppId) {
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [consent] = await tx
              .delete(oauthConsent)
              .where(
                and(
                  eq(oauthConsent.id, appId),
                  eq(oauthConsent.userId, member.userId),
                  eq(oauthConsent.referenceId, member.organizationId)
                )
              )
              .returning({ clientId: oauthConsent.clientId });
            if (consent === undefined) {
              return false;
            }
            await tx
              .delete(oauthAccessToken)
              .where(grantedTo(oauthAccessToken, consent.clientId, member));
            await tx
              .delete(oauthRefreshToken)
              .where(grantedTo(oauthRefreshToken, consent.clientId, member));
            return true;
          })
        );
      },
      (effect, member, appId) =>
        Effect.annotateLogs(effect, {
          appId,
          organizationId: member.organizationId,
        })
    );

    return OAuthGrants.of({ list, revoke, verify });
  })
);
