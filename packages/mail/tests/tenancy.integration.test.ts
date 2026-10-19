import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount, mailThread } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect } from "effect";

it.layer(TestDatabase)("mail tenancy constraints", (it) => {
  it.effect(
    "rejects a thread whose organization does not own its account",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const owner = yield* seedOrganization("owner");
        const other = yield* seedOrganization("other");
        const now = new Date(0);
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
          Effect.tryPromise(() =>
            db.insert(mailThread).values({
              id: `mthr_${organizationId}`,
              organizationId,
              accountId: "macc_owner",
              providerThreadId: organizationId,
              subject: "Hello",
              snippet: "Hi",
              lastMessageAt: now,
            })
          ).pipe(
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
});
