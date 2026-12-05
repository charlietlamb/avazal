import { hashToken } from "@avazal/accounts/oauth/token-hash";
import { member } from "@avazal/accounts/tables/members";
import { oauthAccessToken } from "@avazal/ledger/db/tables/oauth";
import { and, eq, gt } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { AuthDatabase } from "./auth-database";
import { ACCESS_TOKEN_PREFIX } from "./ledger-auth";

export const LedgerGrant = Schema.Struct({
  userId: Schema.String,
  organizationId: Schema.String,
  scopes: Schema.Array(Schema.String),
  role: Schema.String,
});
export type LedgerGrant = typeof LedgerGrant.Type;

const ADMIN_ROLES = new Set(["admin", "owner"]);

export const isAdminRole = (role: string) =>
  role.split(",").some((part) => ADMIN_ROLES.has(part.trim()));

const decodeGrant = Schema.decodeUnknownOption(LedgerGrant);

export class LedgerGrants extends Context.Tag(
  "@avazal/ledger-api/LedgerGrants"
)<
  LedgerGrants,
  {
    readonly verify: (
      token: string
    ) => Effect.Effect<Option.Option<LedgerGrant>>;
  }
>() {}

export const LedgerGrantsLive = Layer.effect(
  LedgerGrants,
  Effect.map(AuthDatabase, (db) => ({
    verify: Effect.fn("LedgerGrants.verify")(function* (token: string) {
      if (!token.startsWith(ACCESS_TOKEN_PREFIX)) {
        return Option.none<LedgerGrant>();
      }
      const now = new Date(yield* Clock.currentTimeMillis);
      const [row] = yield* Effect.promise(() =>
        db
          .select({
            userId: oauthAccessToken.userId,
            organizationId: oauthAccessToken.referenceId,
            scopes: oauthAccessToken.scopes,
            role: member.role,
          })
          .from(oauthAccessToken)
          .innerJoin(
            member,
            and(
              eq(member.userId, oauthAccessToken.userId),
              eq(member.organizationId, oauthAccessToken.referenceId)
            )
          )
          .where(
            and(
              eq(
                oauthAccessToken.token,
                hashToken(token.slice(ACCESS_TOKEN_PREFIX.length))
              ),
              gt(oauthAccessToken.expiresAt, now)
            )
          )
          .limit(1)
      );
      return decodeGrant(row);
    }),
  }))
);
