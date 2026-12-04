import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentConnection } from "@avazal/db/schema";
import type { OAuthTokens } from "@avazal/harnesses/client-of";
import type { TokenSource } from "@avazal/harnesses/harness";
import { harnessError } from "@avazal/harnesses/harness-error";
import type { OAuthSecret } from "@avazal/harnesses/schema/secret";
import { Provider } from "@avazal/schema/agents/connections/access";
import { PROVIDERS } from "@avazal/schema/agents/connections/providers";
import { eq } from "drizzle-orm";
import { Clock, Effect, Option, Schema, SynchronizedRef } from "effect";
import { refreshingToken } from "../connections/oauth-token";
import { OAuthFlows } from "./oauth-flows";
import { SealedConnections } from "./sealed-rows";

export interface TokenOwner {
  readonly id: string;
  readonly organizationId: string;
  readonly provider: string;
}

const decodeProvider = Schema.decodeUnknownSync(Provider);

const newer = (stored: OAuthSecret, current: OAuthSecret) =>
  stored.expiresAt.getTime() > current.expiresAt.getTime();

export const makeConnectionTokens = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const flows = yield* OAuthFlows;
  const sources = yield* SynchronizedRef.make(new Map<string, TokenSource>());

  const stored = (owner: TokenOwner) =>
    Effect.promise(() =>
      db.select().from(agentConnection).where(eq(agentConnection.id, owner.id))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(SealedConnections, rows)),
      Effect.map((rows) =>
        Option.fromNullable(rows[0]?.secret).pipe(
          Option.filter(
            (secret): secret is OAuthSecret => secret._tag === "OAuth"
          )
        )
      )
    );

  const save = (owner: TokenOwner, secret: OAuthSecret) =>
    Effect.gen(function* () {
      const [row] = yield* sealed.seal(SealedConnections, [
        { id: owner.id, organizationId: owner.organizationId, secret },
      ]);
      const at = new Date(yield* Clock.currentTimeMillis);
      yield* Effect.promise(() =>
        db
          .update(agentConnection)
          .set({
            secret: row?.secret,
            expiresAt: secret.expiresAt,
            updatedAt: at,
          })
          .where(eq(agentConnection.id, owner.id))
      );
    });

  const broken = (owner: TokenOwner, provider: Provider) =>
    Effect.flatMap(Clock.currentTimeMillis, (ms) =>
      Effect.promise(() =>
        db
          .update(agentConnection)
          .set({ status: "broken", updatedAt: new Date(ms) })
          .where(eq(agentConnection.id, owner.id))
      )
    ).pipe(
      Effect.zipRight(
        Effect.fail(
          harnessError(
            "unauthorized",
            `${PROVIDERS[provider].name} sign-in expired. Reconnect it in Settings.`
          )
        )
      )
    );

  const renew = (owner: TokenOwner) => (current: OAuthSecret) =>
    Effect.gen(function* () {
      const provider = decodeProvider(owner.provider);
      const latest = Option.getOrElse(yield* stored(owner), () => current);
      if (newer(latest, current)) {
        return latest;
      }
      const next = yield* flows
        .refresh(provider, latest)
        .pipe(
          Effect.catchTag("OAuthGrantRevoked", () => broken(owner, provider))
        );
      yield* save(owner, next);
      return next;
    }).pipe(
      Effect.withSpan("ConnectionTokens.renew"),
      Effect.annotateLogs({ connectionId: owner.id })
    );

  const tokenOf =
    (owner: TokenOwner): OAuthTokens =>
    (secret) =>
      SynchronizedRef.modifyEffect(sources, (map) => {
        const existing = map.get(owner.id);
        return existing === undefined
          ? Effect.map(
              refreshingToken(secret, renew(owner)),
              (source) => [source, new Map(map).set(owner.id, source)] as const
            )
          : Effect.succeed([existing, map] as const);
      });

  return { tokenOf };
});
