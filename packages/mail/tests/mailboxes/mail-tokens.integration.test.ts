import { expect } from "bun:test";
import { makeConnectionsMemory } from "@avazal/auth/connections/connections";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { account, mailAccount } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Duration, Effect, Layer, TestClock } from "effect";
import {
  MailAccounts,
  MailAccountsLive,
} from "../../src/repositories/accounts/mail-accounts";
import {
  MailTokens,
  MailTokensLive,
} from "../../src/services/mailboxes/mail-tokens";

const connections = makeConnectionsMemory();

const Harness = MailTokensLive.pipe(
  Layer.provideMerge(connections.layer),
  Layer.provideMerge(MailAccountsLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const liveMailbox = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const { organizationId, userId } = yield* seedOrganization(slug);
    const sub = `sub-${slug}`;
    yield* Effect.promise(() =>
      db.insert(account).values({
        id: `acct_${slug}`,
        accountId: sub,
        providerId: "gmail",
        userId,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    );
    const id = yield* mailboxes
      .create({
        id: MailAccountId.make(`macc_${slug}`),
        organizationId,
        userId,
        authAccountId: `acct_${slug}`,
        provider: "gmail",
        email: `${slug}@example.com`,
        now: new Date(0),
      })
      .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
      yield* mailboxes.applySignal(id, { _tag: signal }, new Date(0));
    }
    return { id, sub };
  });

const statusOf = (id: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({
          status: mailAccount.status,
          reason: mailAccount.statusReason,
        })
        .from(mailAccount)
        .where(eq(mailAccount.id, id));
      return row;
    })
  );

const providerCall = (id: MailAccountId) =>
  Effect.flatMap(MailTokens, (tokens) =>
    tokens.accessToken(id).pipe(
      Effect.zipRight(tokens.refreshAccessToken(id)),
      Effect.match({
        onFailure: (error) => error._tag,
        onSuccess: () => "token",
      })
    )
  );

const attempt = (id: MailAccountId) =>
  Effect.flatMap(MailTokens, (tokens) =>
    tokens.accessToken(id).pipe(
      Effect.match({
        onFailure: (error) => error._tag,
        onSuccess: () => "token",
      })
    )
  );

it.layer(Harness)("MailTokens over Connections", (it) => {
  it.effect("one refresh failure degrades the mailbox", () =>
    Effect.gen(function* () {
      const { id, sub } = yield* liveMailbox("once");
      connections.control.fail(sub);

      expect(yield* attempt(id)).toBe("Transient");
      expect(yield* statusOf(id)).toEqual({
        status: "Degraded",
        reason: "token refresh failed",
      });
    })
  );

  it.effect("three failures across fifteen minutes require reauth", () =>
    Effect.gen(function* () {
      const { id, sub } = yield* liveMailbox("thrice");
      connections.control.fail(sub);

      const outcomes = [yield* attempt(id)];
      yield* TestClock.adjust(Duration.minutes(5));
      outcomes.push(yield* attempt(id));
      yield* TestClock.adjust(Duration.minutes(10));
      outcomes.push(yield* attempt(id));

      expect(outcomes).toEqual(["Transient", "Transient", "AuthRevoked"]);
      expect((yield* statusOf(id))?.status).toBe("ReauthRequired");
    })
  );

  it.effect("a success in between resets the count", () =>
    Effect.gen(function* () {
      const { id, sub } = yield* liveMailbox("reset");

      connections.control.fail(sub);
      const outcomes = [yield* attempt(id)];
      yield* TestClock.adjust(Duration.minutes(10));
      connections.control.grant(sub, "ya29.token");
      outcomes.push(yield* attempt(id));
      connections.control.fail(sub);
      outcomes.push(yield* attempt(id));
      yield* TestClock.adjust(Duration.minutes(10));
      outcomes.push(yield* attempt(id));

      expect(outcomes).toEqual([
        "Transient",
        "token",
        "Transient",
        "Transient",
      ]);
      expect((yield* statusOf(id))?.status).toBe("Degraded");
    })
  );

  it.effect(
    "a cached token Gmail rejects never resets the count, so a revoked grant reaches reauth",
    () =>
      Effect.gen(function* () {
        const { id, sub } = yield* liveMailbox("revoked");
        connections.control.grant(sub, "ya29.cached");
        connections.control.revoke(sub);

        const outcomes = [yield* providerCall(id)];
        yield* TestClock.adjust(Duration.minutes(5));
        outcomes.push(yield* providerCall(id));
        yield* TestClock.adjust(Duration.minutes(10));
        outcomes.push(yield* providerCall(id));

        expect(outcomes).toEqual(["Transient", "Transient", "AuthRevoked"]);
        expect((yield* statusOf(id))?.status).toBe("ReauthRequired");
      })
  );
});
