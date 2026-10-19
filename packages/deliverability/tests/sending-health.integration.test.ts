import { expect } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Database } from "@avazal/db/client";
import { mailAccount, mailEvent, mailSyncState } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/mail/account";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Either, Layer } from "effect";
import { TestDnsResolver } from "../src/ports/dns-resolver";
import { DeliveryFailuresLive } from "../src/repositories/delivery-failures";
import { SendingDomainsLive } from "../src/repositories/sending-domains";
import { RampConfig } from "../src/services/ramp-config";
import { RampHistoriesLive } from "../src/services/ramp-histories";
import {
  SendingHealth,
  SendingHealthLive,
} from "../src/services/sending-health";

const DOMAIN = "fund.example";

const zone: { txt: Record<string, readonly string[]> } = {
  txt: {
    [DOMAIN]: ["v=spf1 include:_spf.google.com ~all"],
    "_spf.google.com": ["v=spf1 ip4:35.190.247.0/24 ~all"],
    [`_dmarc.${DOMAIN}`]: [`v=DMARC1; p=none; rua=mailto:dmarc@${DOMAIN}`],
  },
};

const Live = SendingHealthLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      SendingDomainsLive,
      MailAccountsLive,
      DeliveryFailuresLive,
      MailStoreLive,
      TestDnsResolver(zone),
      RampHistoriesLive.pipe(
        Layer.provide(
          Layer.mergeAll(
            OutboxRepositoryLive,
            SendingDomainsLive,
            DeliveryFailuresLive,
            MailStoreLive,
            Layer.succeed(RampConfig, {
              startPerDay: 20,
              weeklyGrowth: 1.2,
              weeks: 6,
              workdayStartHour: 9,
              workdayEndHour: 17,
              workingDays: [1, 2, 3, 4, 5],
              minGapMinutes: undefined,
            })
          )
        )
      )
    )
  ),
  Layer.provideMerge(TestDatabase)
);

const seedMailbox = (
  id: string,
  email: string,
  userId: string,
  organizationId: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = new Date(0);
    yield* Effect.promise(async () => {
      await db.insert(mailAccount).values({
        id,
        organizationId,
        userId,
        provider: "gmail",
        email,
        status: "Live",
        createdAt: now,
        updatedAt: now,
      });
      await db
        .insert(mailSyncState)
        .values({ accountId: id, organizationId, updatedAt: now });
    });
  });

const healthEvents = (accountId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db.select().from(mailEvent).where(eq(mailEvent.accountId, accountId))
    );
    return rows
      .filter((row) => row.type === "sending_health.changed")
      .map((row) => row.payload);
  });

it.layer(Live)("SendingHealth", (it) => {
  it.effect(
    "checks the owner's domains, stores them, and emits on change",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("sender");
        yield* seedMailbox(
          "macc_work",
          `ana@${DOMAIN}`,
          owner.userId,
          owner.organizationId
        );
        yield* seedMailbox(
          "macc_personal",
          "ana@gmail.com",
          owner.userId,
          owner.organizationId
        );
        const session = {
          organizationId: owner.organizationId,
          userId: owner.userId,
        };
        const health = yield* SendingHealth;

        const overview = yield* health.overview(session);
        expect(overview.map((entry) => [entry.domain, entry.state])).toEqual([
          ["gmail.com", "not_enough_data"],
          [DOMAIN, "action"],
        ]);
        expect(
          overview[1]?.items.map((entry) => [entry.id, entry.state])
        ).toEqual([
          ["spf", "good"],
          ["dkim", "action"],
          ["dmarc", "good"],
          ["bounce_rate", "not_enough_data"],
          ["policy_rejections", "not_enough_data"],
          ["ramp", "good"],
          ["postmaster", "not_applicable"],
        ]);
        expect(overview.map((entry) => entry.postmaster)).toEqual([
          undefined,
          { _tag: "NeedsPermission", accountId: "macc_work" },
        ]);

        expect(yield* healthEvents("macc_work")).toEqual([]);

        const key = generateKeyPairSync("rsa", { modulusLength: 2048 })
          .publicKey.export({ type: "spki", format: "der" })
          .toString("base64");
        zone.txt[`google._domainkey.${DOMAIN}`] = [`v=DKIM1; k=rsa; p=${key}`];
        const fixed = yield* health.domain(session, DOMAIN.toUpperCase());
        expect(fixed.items.find((item) => item.id === "dkim")?.state).toBe(
          "good"
        );
        yield* health.checkAll();
        expect(yield* healthEvents("macc_work")).toEqual([
          {
            _tag: "sending_health.changed",
            accountId: "macc_work",
            domain: DOMAIN,
            state: "good",
          },
        ]);
        expect(yield* healthEvents("macc_personal")).toEqual([]);

        const missing = yield* Effect.either(
          health.domain(session, "other.example")
        );
        expect(Either.isLeft(missing) && missing.left._tag).toBe(
          "SendingDomainNotFound"
        );
      })
  );

  it.effect("checks only the connected account's domain", () =>
    Effect.gen(function* () {
      const other = yield* seedOrganization("solo");
      yield* seedMailbox(
        "macc_solo",
        "bo@solo.example",
        other.userId,
        other.organizationId
      );
      const health = yield* SendingHealth;
      expect(yield* health.checkAll(toMailAccountId("macc_solo"))).toBe(1);
      const overview = yield* health.overview({
        organizationId: other.organizationId,
        userId: other.userId,
      });
      expect(overview.map((entry) => entry.domain)).toEqual(["solo.example"]);
    })
  );
});
