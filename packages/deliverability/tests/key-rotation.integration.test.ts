import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import {
  KeyRotation,
  KeyRotationLive,
} from "@avazal/crypto/rotation/key-rotation";
import { mailScope } from "@avazal/crypto/scopes/scope";
import { sealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { Database } from "@avazal/db/client";
import { mailAccount, mailRecipientSuppression } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import type { RecipientSuppression } from "../src/domain/dns/records";
import {
  RecipientSuppressions,
  RecipientSuppressionsLive,
} from "../src/repositories/recipient-suppressions";
import { DeliverabilitySealedTables } from "../src/repositories/sealed-registry";

const accountId = toMailAccountId("macc_rotate");

const Live = Layer.mergeAll(
  RecipientSuppressionsLive,
  KeyRotationLive(sealedRegistry(DeliverabilitySealedTables))
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const lookupKeyIds = Effect.gen(function* () {
  const db = yield* Database;
  const rows = yield* Effect.promise(() =>
    db
      .select({ lookup: mailRecipientSuppression.addressLookup })
      .from(mailRecipientSuppression)
      .where(eq(mailRecipientSuppression.accountId, accountId))
      .orderBy(asc(mailRecipientSuppression.createdAt))
  );
  return rows.map((row) =>
    Buffer.from(row.lookup.subarray(0, 16)).toString("hex")
  );
});

const hex = (id: string) => id.replaceAll("-", "");

it.layer(Live, 60_000)("key rotation over lookup row ids", (it) => {
  it.effect(
    "re-hashes lookup primary keys and folds a duplicate written under the new key into one row",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const owner = yield* seedOrganization("rotate-lookups");
        const at = new Date(0);
        yield* Effect.promise(() =>
          db.insert(mailAccount).values({
            id: accountId,
            organizationId: owner.organizationId,
            userId: owner.userId,
            provider: "gmail",
            email: "owner@fund.example",
            status: "Live",
            createdAt: at,
            updatedAt: at,
          })
        );
        const suppression = (
          address: string,
          createdAt: Date
        ): RecipientSuppression => ({
          accountId,
          address,
          organizationId: owner.organizationId,
          reason: "hard_bounce",
          sourceReportMessageId: null,
          expiresAt: null,
          createdAt,
        });
        const suppressions = yield* RecipientSuppressions;
        yield* suppressions.suppress([
          suppression("gone@outlook.example", new Date(1000)),
          suppression("moved@outlook.example", new Date(2000)),
        ]);
        const rotation = yield* KeyRotation;
        const ticket = yield* rotation.start(mailScope(accountId));
        yield* suppressions.suppress([
          suppression("GONE@outlook.example", new Date(3000)),
        ]);
        const current = (yield* (yield* Keyring).forScope(mailScope(accountId)))
          .current.id;
        const before = yield* lookupKeyIds;

        const step = yield* rotation.step(ticket, 200);
        const after = yield* lookupKeyIds;
        const found = yield* suppressions.get(
          accountId,
          "Gone@Outlook.example"
        );

        expect({
          before,
          step,
          after,
          found: Option.map(found, (row) => [row.address, row.createdAt]),
          moved: Option.isSome(
            yield* suppressions.get(accountId, "moved@outlook.example")
          ),
        }).toEqual({
          before: [hex(ticket.keyId), hex(ticket.keyId), hex(current)],
          step: { _tag: "Resealed", rows: 2 },
          after: [hex(current), hex(current)],
          found: Option.some(["GONE@outlook.example", new Date(3000)]),
          moved: true,
        });
      })
  );
});
