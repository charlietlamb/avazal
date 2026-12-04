import { makeConnectionsMemory } from "@avazal/auth/connections/connections";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { connectFakeGmailAccount } from "@avazal/mail/testing/mailboxes/fake-gmail-account";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Layer } from "effect";
import { GmailConfig } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuotaLive } from "../src/transport/quota";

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
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
);

export const connectAccount = (slug: string) =>
  Effect.map(
    connectFakeGmailAccount(slug, { grant: connections.control.grant }),
    ({ accountId, sub }) => ({ accountId, sub })
  );
