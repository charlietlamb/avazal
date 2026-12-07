import { AccountsConfig } from "@avazal/accounts/accounts-config";
import { session } from "@avazal/accounts/tables/sessions";
import { bearerToken } from "@avazal/ledger/api/bearer-token";
import {
  type CallerShape,
  type Credential,
  heldScopes,
} from "@avazal/ledger/api/caller";
import { Directory } from "@avazal/ledger/api/directory";
import { KeyRequired } from "@avazal/ledger/schema/api-errors";
import type { StoreUnavailable } from "@avazal/ledger/schema/errors";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { LedgerScope } from "@avazal/ledger/schema/oauth-scopes";
import { personOf } from "@avazal/ledger/schema/person-of";
import { KeyStore } from "@avazal/ledger/store/keys/key-store";
import { storeCall } from "@avazal/ledger/store/store-call";
import { eq } from "drizzle-orm";
import { Context, type DateTime, Effect, Layer, Option, Schema } from "effect";
import { AuthDatabase } from "./auth-database";
import { LedgerAuth } from "./ledger-auth";
import { LedgerGrants } from "./ledger-grants";

interface Claim {
  readonly credential: Credential;
  readonly granted: readonly string[] | "held";
  readonly issuedAt?: DateTime.Utc;
  readonly orgId: string;
  readonly sessionId?: string;
  readonly userId: string;
}

const isScope = Schema.is(LedgerScope);

const FORGEABLE_SITES: ReadonlySet<string> = new Set([
  "cross-site",
  "same-site",
]);

const signedOut = new KeyRequired({
  hint: "Send an avl_ API key or an OAuth token as `Authorization: Bearer …`, or sign in on www.avazal.com. Keys that are revoked or expired, or whose member left the organization, stop working.",
});

type Resolve = (
  headers: Headers
) => Effect.Effect<CallerShape, KeyRequired | StoreUnavailable>;

export class Callers extends Context.Tag("@avazal/ledger-api/Callers")<
  Callers,
  { readonly resolve: Resolve; readonly navigation: Resolve }
>() {}

export const CallersLive = Layer.effect(
  Callers,
  Effect.gen(function* () {
    const auth = yield* LedgerAuth;
    const db = yield* AuthDatabase;
    const grants = yield* LedgerGrants;
    const keys = yield* KeyStore;
    const directory = yield* Directory;
    const { trustedOrigins } = yield* AccountsConfig;

    const fromToken = (token: string) =>
      Effect.flatMap(grants.verify(token), (grant) =>
        Option.isSome(grant)
          ? Effect.succeedSome<Claim>({
              credential: "oauth",
              granted: grant.value.scopes,
              orgId: grant.value.organizationId,
              userId: grant.value.userId,
            })
          : Effect.map(
              keys.verify(token),
              Option.map(
                (key): Claim => ({
                  credential: key.kind === "api" ? "key" : "run",
                  granted: key.scopes,
                  issuedAt: key.createdAt,
                  orgId: key.orgId,
                  userId: key.createdBy,
                })
              )
            )
      );

    const isForged = (headers: Headers) => {
      const origin = headers.get("origin");
      return (
        (origin !== null && !trustedOrigins.includes(origin)) ||
        FORGEABLE_SITES.has(headers.get("sec-fetch-site") ?? "")
      );
    };

    const traceReturn = (headers: Headers, session: boolean, org: boolean) =>
      Effect.logInfo("ledger provider return caller").pipe(
        Effect.annotateLogs({
          cookieSent: headers.has("cookie"),
          sessionCookie: (headers.get("cookie") ?? "").includes(
            "avazal.session_token"
          ),
          origin: headers.has("origin"),
          site: headers.get("sec-fetch-site") ?? "none",
          mode: headers.get("sec-fetch-mode") ?? "none",
          dest: headers.get("sec-fetch-dest") ?? "none",
          session,
          org,
        })
      );

    const fromSession = (headers: Headers, navigation: boolean) =>
      Effect.gen(function* () {
        if (!navigation && isForged(headers)) {
          return Option.none<Claim>();
        }
        const found = yield* Effect.promise(() =>
          auth.api.getSession({ headers })
        );
        if (found === null) {
          if (navigation) {
            yield* traceReturn(headers, false, false);
          }
          return Option.none<Claim>();
        }
        const [row] = yield* storeCall(() =>
          db
            .select({ orgId: session.activeOrganizationId })
            .from(session)
            .where(eq(session.id, found.session.id))
            .limit(1)
        );
        if (navigation) {
          yield* traceReturn(headers, true, Boolean(row?.orgId));
        }
        return Option.map(
          Option.fromNullable(row?.orgId),
          (orgId): Claim => ({
            credential: "session",
            sessionId: found.session.id,
            granted: "held",
            orgId,
            userId: found.user.id,
          })
        );
      });

    const resolveWith =
      (navigation: boolean): Resolve =>
      (headers) =>
        Effect.gen(function* () {
          const token = bearerToken(headers);
          const claim = yield* (
            token === undefined
              ? fromSession(headers, navigation)
              : fromToken(token)
          ).pipe(
            Effect.flatten,
            Effect.catchTag("NoSuchElementException", () => signedOut)
          );
          const role = yield* directory
            .role(claim.orgId, claim.userId, claim.issuedAt)
            .pipe(
              Effect.flatten,
              Effect.catchTag("NoSuchElementException", () => signedOut)
            );
          const held = heldScopes(role);
          const scopes =
            claim.granted === "held"
              ? held
              : held.filter((scope) => claim.granted.includes(scope));
          return {
            orgId: OrganizationId.make(claim.orgId),
            principal: claim.userId,
            person: personOf(claim.userId),
            role,
            credential: claim.credential,
            sessionId: claim.sessionId,
            scopes: scopes.filter(isScope),
          };
        });

    return Callers.of({
      resolve: resolveWith(false),
      navigation: resolveWith(true),
    });
  })
);
