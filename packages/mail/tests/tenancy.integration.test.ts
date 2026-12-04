import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { mailAccount, mailThread } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { MailThreads } from "../src/repositories/sealing/sealed-tables";

it.layer(WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase)))(
  "mail tenancy constraints",
  (it) => {
    it.effect(
      "rejects a thread whose organization does not own its account",
      () =>
        Effect.gen(function* () {
          const db = yield* Database;
          const owner = yield* seedOrganization("owner");
          const other = yield* seedOrganization("other");
          const now = new Date(0);
          const sealed = yield* SealedTables;
          yield* Effect.promise(() =>
            db.insert(mailAccount).values({
              id: "macc_owner",
              organizationId: owner.organizationId,
              userId: owner.userId,
              provider: "gmail",
              email: "owner@example.com",
              status: "Live",
              createdAt: now,
              updatedAt: now,
            })
          );
          const thread = (organizationId: string) =>
            sealed
              .seal(MailThreads, [
                {
                  id: `mthr_${organizationId}`,
                  organizationId,
                  accountId: "macc_owner",
                  providerThreadId: organizationId,
                  subject: "Hello",
                  snippet: "Hi",
                  lastMessageAt: now,
                },
              ])
              .pipe(
                Effect.flatMap((rows) =>
                  Effect.tryPromise(() => db.insert(mailThread).values(rows))
                )
              )
              .pipe(
                Effect.match({
                  onFailure: (error) =>
                    String(
                      (error.cause as { cause?: { code?: string } }).cause?.code
                    ),
                  onSuccess: () => "inserted",
                })
              );

          expect(yield* thread(owner.organizationId)).toBe("inserted");
          expect(yield* thread(other.organizationId)).toBe("23503");
        })
    );
  }
);
