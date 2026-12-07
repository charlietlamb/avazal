import { Auth, AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfig } from "@avazal/auth/config";
import { ConnectionsLive } from "@avazal/auth/connections/connections";
import {
  BindConnectionsLive,
  LateConnectionsLive,
} from "@avazal/auth/connections/late-connections";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { OrganizationBrand } from "@avazal/auth/organizations/organization-brand";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { BillingOff } from "@avazal/billing/ports/billing";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { EmailLive } from "@avazal/email";
import { EmailConfig } from "@avazal/email/config";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { TestJobQueue } from "@avazal/jobs/test-job-queue";
import { loopbackOrigins } from "@avazal/schema/public/loopback-origins";
import { browserSession, startLink } from "@avazal/testing/auth-session";
import { Effect, Layer, Option, Redacted } from "effect";
import { makeMailAccountHooks } from "../../src/adapters/mail-account-hooks";
import { MailAccountsLive } from "../../src/repositories/accounts/mail-accounts";
import { MailJobsLive } from "../../src/services/mail-jobs";
import { ConnectMailboxLive } from "../../src/services/mailboxes/connect-mailbox";
import {
  DisconnectMailboxLive,
  MailboxReleases,
} from "../../src/services/mailboxes/disconnect-mailbox";
import { MailTokensLive } from "../../src/services/mailboxes/mail-tokens";
import { MailboxReconnectsLive } from "../../src/services/mailboxes/mailbox-reconnects";
import { releasingProvider } from "../outbox/release-fakes";

const API_ORIGIN = "http://127.0.0.1:3003";
export const WEB_URL = "http://localhost:3005";

const AuthConfigFromFake = Layer.effect(
  AuthConfig,
  Effect.map(GmailFake, (fake) => ({
    github: undefined,
    google: undefined,
    gmail: {
      clientId: "test-client",
      clientSecret: Redacted.make("test-secret"),
      authorizationUrl: `${fake.baseUrl}/o/oauth2/v2/auth`,
      tokenUrl: fake.tokenUrl,
      userInfoUrl: `${fake.baseUrl}/userinfo`,
    },
    secret: Redacted.make("test-secret-at-least-32-characters-long"),
    trustedOrigins: [WEB_URL],
    url: API_ORIGIN,
    origins: loopbackOrigins(API_ORIGIN),
    passwordSignIn: true,
  }))
);

const AuthTest = AuthLive.pipe(
  Layer.provide(EmailLive),
  Layer.provide(
    Layer.mergeAll(
      AuthConfigFromFake,
      Layer.succeed(EmailConfig, {
        apiKey: Option.none(),
        appName: "Avazal",
        from: "Avazal <test@example.com>",
      }),
      BillingOff,
      Layer.succeed(OrganizationDeletion, {
        beforeDelete: async () => undefined,
      }),
      Layer.succeed(OrganizationBrand, { lookup: () => Effect.succeedNone }),
      MemberLifecycleLive.pipe(
        Layer.provide(
          Layer.succeed(MemberAccounts, { deactivate: () => Effect.void })
        )
      )
    )
  )
);

const RemoteReleasesSkipped = Layer.mergeAll(
  releasingProvider(() => undefined),
  Layer.succeed(MailboxReleases, [])
);

const AccountHooksLive = Layer.effect(AccountHooks, makeMailAccountHooks);

export const AuthHarness = BindConnectionsLive.pipe(
  Layer.provide(ConnectionsLive),
  Layer.provideMerge(AuthTest),
  Layer.provideMerge(AccountHooksLive),
  Layer.provideMerge(ConnectMailboxLive),
  Layer.provideMerge(
    DisconnectMailboxLive.pipe(Layer.provide(RemoteReleasesSkipped))
  ),
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(
    Layer.mergeAll(
      MailAccountsLive,
      MailJobsLive,
      MailboxReconnectsLive,
      LateConnectionsLive
    )
  ),
  Layer.provideMerge(TestJobQueue),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
);

export const browser = Effect.map(Auth, (auth) =>
  browserSession((request) => auth.handler(request), API_ORIGIN, WEB_URL)
);

export const linkGmail = (
  session: ReturnType<typeof browserSession>,
  scopes?: readonly string[]
) =>
  Effect.flatMap(
    startLink(session, {
      providerId: "gmail",
      callbackURL: `${WEB_URL}/inbox`,
      ...(scopes ? { scopes } : {}),
    }),
    (authorize) =>
      Effect.promise(async () => {
        const consent = await fetch(authorize, { redirect: "manual" });
        const granted = new URL(consent.headers.get("location") ?? "");
        const callback = await session.get(
          `${granted.pathname}${granted.search}`
        );
        return { authorize, callback };
      })
  );
