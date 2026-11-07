import { expect } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailDeliveryFailure,
  mailRecipientSuppression,
} from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer, Option } from "effect";
import type { DeliveryFailure } from "../src/domain/dns/records";
import {
  DeliveryFailures,
  DeliveryFailuresLive,
} from "../src/repositories/delivery-failures";
import {
  RecipientSuppressions,
  RecipientSuppressionsLive,
} from "../src/repositories/recipient-suppressions";
import {
  SendingDomains,
  SendingDomainsLive,
} from "../src/repositories/sending-domains";

const accountId = toMailAccountId("macc_health");

const seedAccount = Effect.gen(function* () {
  const db = yield* Database;
  const owner = yield* seedOrganization("health");
  const now = new Date(0);
  yield* Effect.promise(() =>
    db.insert(mailAccount).values({
      id: accountId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      provider: "gmail",
      email: "owner@fund.example",
      status: "Live",
      createdAt: now,
      updatedAt: now,
    })
  );
  return owner;
});

const Repositories = Layer.mergeAll(
  DeliveryFailuresLive,
  RecipientSuppressionsLive,
  SendingDomainsLive
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const rowsAsText = Effect.gen(function* () {
  const db = yield* Database;
  const rows = yield* Effect.promise(() =>
    Promise.all([
      db.select().from(mailDeliveryFailure),
      db.select().from(mailRecipientSuppression),
    ])
  );
  return rows
    .flat()
    .flatMap((row) => Object.values(row))
    .map((value) =>
      value instanceof Uint8Array
        ? Buffer.from(value).toString("latin1")
        : String(value)
    )
    .join("\n");
});

it.layer(Repositories)("deliverability repositories", (it) => {
  it.effect("store failures, suppressions and domain checks", () =>
    Effect.gen(function* () {
      const owner = yield* seedAccount;
      const failures = yield* DeliveryFailures;
      const suppressions = yield* RecipientSuppressions;
      const domains = yield* SendingDomains;

      const failure: DeliveryFailure = {
        reportMessageId: "mmsg_report",
        recipient: "gone@outlook.example",
        accountId,
        organizationId: owner.organizationId,
        outboxId: null,
        sentMessageId: null,
        statusCode: "5.1.1",
        class: "hard",
        receiver: "outlook.example",
        diagnostic: "550 5.1.1 User unknown",
        reportedAt: new Date("2026-10-18T10:00:00Z"),
      };

      expect(yield* failures.record([failure])).toEqual([failure]);
      expect(yield* failures.record([failure])).toEqual([]);
      expect(
        yield* failures.get("mmsg_report", "gone@outlook.example")
      ).toEqual(Option.some(failure));
      expect(yield* failures.get("mmsg_report", "other@x.example")).toEqual(
        Option.none()
      );
      expect(
        yield* failures.get("mmsg_report", "GONE@outlook.example")
      ).toEqual(Option.some(failure));
      expect(
        yield* failures.since(accountId, new Date("2026-10-19T00:00:00Z"))
      ).toEqual([]);

      const now = new Date("2026-10-19T00:00:00Z");
      const afterLastBounce = new Date("2026-10-19T00:00:02Z");
      yield* suppressions.suppress([
        {
          accountId,
          address: "gone@outlook.example",
          organizationId: owner.organizationId,
          reason: "hard_bounce",
          sourceReportMessageId: "mmsg_report",
          expiresAt: null,
          createdAt: now,
        },
        {
          accountId,
          address: "lapsed@outlook.example",
          organizationId: owner.organizationId,
          reason: "hard_bounce",
          sourceReportMessageId: null,
          expiresAt: new Date("2026-10-18T00:00:00Z"),
          createdAt: now,
        },
        {
          accountId,
          address: "moved@outlook.example",
          organizationId: owner.organizationId,
          reason: "hard_bounce",
          sourceReportMessageId: null,
          expiresAt: new Date("2026-11-18T00:00:00Z"),
          createdAt: new Date("2026-10-19T00:00:01Z"),
        },
      ]);
      const active = yield* suppressions.active(
        accountId,
        ["gone@outlook.example", "lapsed@outlook.example", "new@x.example"],
        now
      );
      expect(active.map((entry) => entry.address)).toEqual([
        "gone@outlook.example",
      ]);
      expect(
        (yield* suppressions.activeFor([accountId], afterLastBounce)).map(
          (entry) => [entry.address, entry.createdAt]
        )
      ).toEqual([
        ["moved@outlook.example", new Date("2026-10-19T00:00:01Z")],
        ["gone@outlook.example", now],
      ]);
      expect(
        yield* suppressions.activeFor([toMailAccountId("macc_other")], now)
      ).toEqual([]);
      expect(
        Option.isSome(
          yield* suppressions.get(accountId, "lapsed@outlook.example")
        )
      ).toBe(true);
      expect(
        Option.map(
          yield* suppressions.get(accountId, " Moved@Outlook.example"),
          (entry) => entry.address
        )
      ).toEqual(Option.some("moved@outlook.example"));
      const atRest = yield* rowsAsText;
      for (const plaintext of [
        "gone@",
        "lapsed@",
        "moved@",
        "User unknown",
        "hard_bounce",
      ]) {
        expect(atRest.includes(plaintext)).toBe(false);
      }

      expect(yield* domains.get(owner.organizationId, "fund.example")).toEqual(
        Option.none()
      );
      const first = {
        organizationId: owner.organizationId,
        domain: "fund.example",
        checks: [
          {
            id: "spf" as const,
            state: "good" as const,
            title: "SPF",
            detail: "Google is allowed to send",
            evidence: "v=spf1 include:_spf.google.com ~all",
          },
        ],
        checkedAt: now,
      };
      yield* domains.save(first, []);
      const later = new Date("2026-10-20T00:00:00Z");
      yield* domains.save({ ...first, checks: [], checkedAt: later }, []);
      expect(yield* domains.get(owner.organizationId, "fund.example")).toEqual(
        Option.some({
          ...first,
          checks: [],
          checkedAt: later,
          firstCheckedAt: now,
          postmaster: null,
          warmUp: false,
        })
      );
      const on = yield* domains.setWarmUp(
        owner.organizationId,
        "fund.example",
        true
      );
      const missing = yield* domains.setWarmUp(
        owner.organizationId,
        "other.example",
        true
      );
      yield* domains.save({ ...first, checkedAt: later }, []);
      expect(Option.map(on, (domain) => domain.warmUp)).toEqual(
        Option.some(true)
      );
      expect(missing).toEqual(Option.none());
      expect(
        Option.map(
          yield* domains.get(owner.organizationId, "fund.example"),
          (domain) => domain.warmUp
        )
      ).toEqual(Option.some(true));
    })
  );
});
