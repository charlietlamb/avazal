import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { account, mailAccount } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { MailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Deferred, Effect, Fiber, Layer } from "effect";
import {
  MailProvider,
  type ProviderMailbox,
} from "../../src/ports/mail-provider";
import {
  MailAccounts,
  MailAccountsLive,
} from "../../src/repositories/accounts/mail-accounts";
import {
  DisconnectMailbox,
  DisconnectMailboxLive,
  MailboxReleases,
} from "../../src/services/mailboxes/disconnect-mailbox";
import { readGmailArmBoundary } from "../../src/services/mailboxes/gmail-arm-boundary";
import { releasingMailbox } from "../outbox/release-fakes";

const at = new Date(0);
const email = "owner@example.com";
const scope = scopesFor(["mail"]).join(",");
const profile = Effect.succeed({
  email: email.toUpperCase(),
  cursor: { _tag: "Gmail", historyId: 120n } as const,
});

const mailboxWith = (overrides: Partial<ProviderMailbox>) =>
  MailProvider.of({
    mailbox: () => ({
      ...releasingMailbox(() => undefined, new Set()),
      profile: () => profile,
      ...overrides,
    }),
  });

const Harness = MailAccountsLive.pipe(
  Layer.provide(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const seed = (name: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const owner = yield* seedOrganization(name);
    const accountId = MailAccountId.make(`macc_${name}`);
    const oauthId = `oauth_${name}`;
    const [grant] = yield* Effect.promise(() =>
      db
        .insert(account)
        .values({
          id: oauthId,
          accountId: `provider_${name}`,
          providerId: "gmail",
          userId: owner.userId,
          scope,
          createdAt: at,
          updatedAt: at,
        })
        .returning({
          grantGeneration: account.gmailGrantGeneration,
          credentialVersion: account.gmailCredentialVersion,
        })
    );
    yield* Effect.promise(() =>
      db.insert(mailAccount).values({
        id: accountId,
        authAccountId: oauthId,
        organizationId: owner.organizationId,
        userId: owner.userId,
        provider: "gmail",
        email,
        scope,
        status: "Live",
        backfillCompletedAt: at,
        syncCursor: { _tag: "Gmail", historyId: "100" },
        createdAt: at,
        updatedAt: at,
      })
    );
    if (!(grant?.grantGeneration && grant.credentialVersion)) {
      return yield* Effect.dieMessage("expected a Gmail grant generation");
    }
    return {
      accountId,
      oauthId,
      owner,
      grantGeneration: grant.grantGeneration,
      credentialVersion: grant.credentialVersion,
    };
  });

it.layer(Harness)("Gmail arm boundary", (it) => {
  it.effect("rejects revoked mailbox access while reading the provider", () =>
    Effect.gen(function* () {
      const mailboxes = yield* MailAccounts;
      const { accountId, owner } = yield* seed("arm-revoked");
      const read = readGmailArmBoundary(owner, accountId).pipe(
        Effect.provideService(
          MailProvider,
          mailboxWith({
            profile: () =>
              mailboxes
                .applySignal(accountId, { _tag: "AuthRevoked" }, at)
                .pipe(Effect.zipRight(profile)),
          })
        )
      );
      expect(yield* read).toBeUndefined();
    })
  );

  it.effect(
    "takes a provider boundary only for the matching owner and tenant",
    () =>
      Effect.gen(function* () {
        const {
          accountId,
          oauthId,
          owner,
          grantGeneration,
          credentialVersion,
        } = yield* seed("arm-owner");
        const otherOwner = yield* seedMember(owner.organizationId, "arm-peer");
        const otherOrg = yield* seedOrganization("arm-other-org");
        let requested = 0;
        const read = (viewer: typeof owner | typeof otherOwner) =>
          readGmailArmBoundary(viewer, accountId).pipe(
            Effect.provideService(
              MailProvider,
              mailboxWith({
                profile: () =>
                  Effect.sync(() => {
                    requested += 1;
                  }).pipe(Effect.zipRight(profile)),
              })
            )
          );
        expect(yield* read(otherOwner)).toBeUndefined();
        expect(
          yield* read({ ...owner, organizationId: otherOrg.organizationId })
        ).toBeUndefined();
        expect(requested).toBe(0);
        expect(yield* read(owner)).toEqual({
          accountId,
          email,
          oauthId,
          organizationId: owner.organizationId,
          userId: owner.userId,
          grantGeneration,
          historyId: 120n,
          credentialVersion,
          notBefore: at,
        });
        expect(requested).toBe(1);
      })
  );

  it.effect(
    "rejects the wrong mailbox, an old cursor, and a relink during profile",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { accountId, oauthId, owner } = yield* seed("arm-relink");
        const read = (response: ProviderMailbox["profile"]) =>
          readGmailArmBoundary(owner, accountId).pipe(
            Effect.provideService(
              MailProvider,
              mailboxWith({ profile: response })
            )
          );
        expect(
          yield* read(() =>
            Effect.map(profile, (p) => ({ ...p, email: "wrong@example.com" }))
          )
        ).toBeUndefined();
        expect(
          yield* read(() =>
            Effect.map(profile, (p) => ({
              ...p,
              cursor: { ...p.cursor, historyId: 99n },
            }))
          )
        ).toBeUndefined();

        const replace = Effect.promise(() =>
          db
            .update(account)
            .set({ accessToken: "synthetic-replacement" })
            .where(eq(account.id, oauthId))
        );
        expect(
          yield* read(() => replace.pipe(Effect.zipRight(profile)))
        ).toBeUndefined();
        expect(yield* read(() => profile)).toBeDefined();
      })
  );

  it.effect(
    "fails closed if the pinned credential changes during profile even within the same grant",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { owner, accountId, oauthId, grantGeneration } =
          yield* seed("arm-credential");
        const read = readGmailArmBoundary(owner, accountId).pipe(
          Effect.provideService(
            MailProvider,
            mailboxWith({
              profile: (grant) =>
                Effect.promise(async () => {
                  expect(grant?.pin.rowId).toBe(oauthId);
                  const [refreshed] = await db
                    .update(account)
                    .set({
                      accessToken: "synthetic-refresh",
                      gmailCredentialVersion: crypto.randomUUID(),
                    })
                    .where(eq(account.id, oauthId))
                    .returning({
                      generation: account.gmailGrantGeneration,
                      version: account.gmailCredentialVersion,
                    });
                  expect(refreshed?.generation).toBe(grantGeneration);
                  expect(refreshed?.version).not.toBe(grant?.pin.version);
                }).pipe(Effect.zipRight(profile)),
            })
          )
        );
        expect(yield* read).toBeUndefined();
      })
  );

  it.effect(
    "cannot arm after disconnect begins even while the provider grant is still usable",
    () =>
      Effect.gen(function* () {
        const { owner, accountId } = yield* seed("arm-disconnect");
        const entered = yield* Deferred.make<void>();
        const finish = yield* Deferred.make<void>();
        const readingProfile = yield* Deferred.make<void>();
        const finishProfile = yield* Deferred.make<void>();
        const inFlight = yield* readGmailArmBoundary(owner, accountId).pipe(
          Effect.provideService(
            MailProvider,
            mailboxWith({
              profile: () =>
                Deferred.succeed(readingProfile, undefined).pipe(
                  Effect.zipRight(Deferred.await(finishProfile)),
                  Effect.zipRight(profile)
                ),
            })
          ),
          Effect.fork
        );
        yield* Deferred.await(readingProfile);
        const provider = mailboxWith({
          stopWatch: () =>
            Deferred.succeed(entered, undefined).pipe(
              Effect.zipRight(Deferred.await(finish))
            ),
        });
        const disconnect = Effect.flatMap(DisconnectMailbox, (service) =>
          service.disconnect(accountId)
        ).pipe(
          Effect.provide(DisconnectMailboxLive),
          Effect.provideService(MailProvider, provider),
          Effect.provideService(MailboxReleases, [])
        );
        const fiber = yield* Effect.fork(disconnect);
        yield* Deferred.await(entered);
        const read = readGmailArmBoundary(owner, accountId).pipe(
          Effect.provideService(MailProvider, provider)
        );
        expect(yield* read).toBeUndefined();
        yield* Deferred.succeed(finishProfile, undefined);
        expect(yield* Fiber.join(inFlight)).toBeUndefined();
        yield* Deferred.succeed(finish, undefined);
        yield* Fiber.join(fiber);
        expect(yield* read).toBeUndefined();
      })
  );
});
