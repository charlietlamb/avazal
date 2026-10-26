import { makeConnectionsMemory } from "@avazal/auth/connections";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { MailAccountId } from "@avazal/mail/account";
import { MailAccounts, MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Layer } from "effect";
import { GmailConfig } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuotaLive } from "../src/quota";

export const connections = makeConnectionsMemory();

const GmailConfigFromFake = Layer.effect(
  GmailConfig,
  Effect.map(GmailFake, (fake) => ({
    gmailApiUrl: fake.baseUrl,
    revokeUrl: fake.revokeUrl,
    pubsubTopic: "projects/test/topics/gmail",
    requestTimeout: Duration.seconds(30),
  }))
);

export const ProviderHarness = GmailProviderLive.pipe(
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(
    Layer.mergeAll(
      connections.layer,
      MailAccountsLive,
      GmailConfigFromFake,
      GmailQuotaLive,
      FetchHttpClient.layer
    )
  ),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
);

const issueToken = (tokenUrl: string) =>
  Effect.promise(async () => {
    const response = await fetch(tokenUrl, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "authorization_code" }),
    });
    return ((await response.json()) as { access_token: string }).access_token;
  });

export const connectAccount = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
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
    const accountId = yield* mailboxes
      .create({
        id: MailAccountId.make(`macc_${slug}`),
        organizationId,
        userId,
        authAccountId: `acct_${slug}`,
        provider: "gmail",
        email: fake.emailAddress,
        now: new Date(0),
      })
      .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
      yield* mailboxes.applySignal(accountId, { _tag: signal }, new Date(0));
    }
    connections.control.grant(sub, yield* issueToken(fake.tokenUrl));
    return { accountId, sub };
  });
