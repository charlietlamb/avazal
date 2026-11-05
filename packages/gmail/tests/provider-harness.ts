import { makeConnectionsMemory } from "@avazal/auth/connections";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { connectFakeGmailAccount } from "@avazal/mail/testing/fake-gmail-account";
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

export const connectAccount = (slug: string) =>
  Effect.map(
    connectFakeGmailAccount(slug, { grant: connections.control.grant }),
    ({ accountId, sub }) => ({ accountId, sub })
  );
