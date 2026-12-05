import { session } from "@avazal/accounts/tables/sessions";
import { type Credential, heldScopes } from "@avazal/ledger/api/caller";
import {
  operationName,
  operationNamed,
  requiredScopes,
} from "@avazal/ledger/api/catalog";
import { Directory } from "@avazal/ledger/api/directory";
import { LedgerAuthentication } from "@avazal/ledger/api/ledger-authentication";
import {
  KeyRequired,
  PersonRequired,
  ScopeRequired,
} from "@avazal/ledger/schema/api-errors";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { LedgerScope } from "@avazal/ledger/schema/oauth-scopes";
import { personOf } from "@avazal/ledger/schema/person-of";
import { KeyStore } from "@avazal/ledger/store/keys/key-store";
import { storeCall } from "@avazal/ledger/store/store-call";
import { HttpServerRequest } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { AuthDatabase } from "./auth-database";
import { LedgerAuth } from "./ledger-auth";
import { LedgerGrants } from "./ledger-grants";

const BEARER = /^Bearer\s+(\S+)$/i;
const ORIGIN = "http://ledger.internal";

interface Claim {
  readonly credential: Credential;
  readonly granted: readonly string[] | "held";
  readonly orgId: string;
  readonly userId: string;
}

const isScope = Schema.is(LedgerScope);

const signedOut = new KeyRequired({
  hint: "Send an avl_ API key or an OAuth token as `Authorization: Bearer …`, or sign in on www.avazal.com. Keys that are revoked or expired, or whose member left the organization, stop working.",
});

export const LedgerAuthenticationLive = Layer.effect(
  LedgerAuthentication,
  Effect.gen(function* () {
    const auth = yield* LedgerAuth;
    const db = yield* AuthDatabase;
    const grants = yield* LedgerGrants;
    const keys = yield* KeyStore;
    const directory = yield* Directory;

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
                  orgId: key.orgId,
                  userId: key.createdBy,
                })
              )
            )
      );

    const fromSession = (headers: Headers) =>
      Effect.gen(function* () {
        const found = yield* Effect.promise(() =>
          auth.api.getSession({ headers })
        );
        if (found === null) {
          return Option.none<Claim>();
        }
        const [row] = yield* storeCall(() =>
          db
            .select({ orgId: session.activeOrganizationId })
            .from(session)
            .where(eq(session.id, found.session.id))
            .limit(1)
        );
        return Option.map(
          Option.fromNullable(row?.orgId),
          (orgId): Claim => ({
            credential: "session",
            granted: "held",
            orgId,
            userId: found.user.id,
          })
        );
      });

    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const token = BEARER.exec(request.headers.authorization ?? "")?.[1];
      const claim = yield* (
        token === undefined
          ? fromSession(new Headers(request.headers))
          : fromToken(token)
      ).pipe(
        Effect.flatten,
        Effect.catchTag("NoSuchElementException", () => signedOut)
      );
      const role = yield* directory.role(claim.orgId, claim.userId).pipe(
        Effect.flatten,
        Effect.catchTag("NoSuchElementException", () => signedOut)
      );
      const held = heldScopes(role);
      const scopes =
        claim.granted === "held"
          ? held
          : held.filter((scope) => claim.granted.includes(scope));
      const pathname = new URL(request.url, ORIGIN).pathname;
      const operation = operationNamed(operationName(pathname));
      if (
        claim.credential !== "session" &&
        Option.exists(operation, ({ personOnly }) => personOnly)
      ) {
        return yield* new PersonRequired({
          hint: "Only a signed-in person can call this, from the Avazal web app. Keys and agents can't.",
        });
      }
      const scope = requiredScopes().get(pathname) ?? null;
      if (scope !== null && !scopes.includes(scope)) {
        return yield* new ScopeRequired({
          scope,
          hint: `This credential is missing the ${scope} scope. Create a key with it in Settings → API keys, or reconnect and grant it.`,
        });
      }
      return {
        orgId: OrganizationId.make(claim.orgId),
        principal: claim.userId,
        person: personOf(claim.userId),
        role,
        credential: claim.credential,
        scopes: scopes.filter(isScope),
      };
    }).pipe(
      Effect.tapError((error) =>
        Effect.logInfo("ledger request rejected").pipe(
          Effect.annotateLogs({ reason: error._tag })
        )
      ),
      Effect.withSpan("LedgerAuthentication")
    );
  })
);
