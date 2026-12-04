import { AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfigLive } from "@avazal/auth/config";
import { ConnectionsLive } from "@avazal/auth/connections/connections";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { OrganizationBrand } from "@avazal/auth/organizations/organization-brand";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { BillingOff } from "@avazal/billing/ports/billing";
import { Database, DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { mailAccount } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { FetchHttpClient } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { GmailConfigLive } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuota, GmailQuotaLive } from "../src/transport/quota";

const email = process.argv[2];

const ignoreHooks = Layer.succeed(AccountHooks, {
  onLinked: async () => undefined,
  onUpdated: async () => undefined,
  onUnlinking: async () => undefined,
});

const ProbeLive = GmailProviderLive.pipe(
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(MailAccountsLive),
  Layer.provideMerge(ConnectionsLive),
  Layer.provideMerge(
    AuthLive.pipe(
      Layer.provide(EmailLive),
      Layer.provide(
        Layer.mergeAll(
          AuthConfigLive,
          EmailConfigLive,
          ignoreHooks,
          BillingOff,
          Layer.succeed(OrganizationDeletion, {
            beforeDelete: async () => undefined,
          }),
          Layer.succeed(OrganizationBrand, {
            lookup: () => Effect.succeedNone,
          }),
          MemberLifecycleLive.pipe(
            Layer.provide(
              Layer.succeed(MemberAccounts, { deactivate: () => Effect.void })
            )
          )
        )
      )
    )
  ),
  Layer.provideMerge(
    Layer.mergeAll(GmailConfigLive, GmailQuotaLive, FetchHttpClient.layer)
  ),
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const probe = Effect.gen(function* () {
  if (!email) {
    return yield* Effect.die("usage: bun run probe <connected email>");
  }
  const db = yield* Database;
  const accounts = yield* Effect.promise(() =>
    db
      .select({ id: mailAccount.id })
      .from(mailAccount)
      .where(
        and(eq(mailAccount.provider, "gmail"), eq(mailAccount.email, email))
      )
  );
  const [account] = accounts;
  if (!account || accounts.length > 1) {
    return yield* Effect.die(
      `expected one connected Gmail mailbox for ${email}, found ${accounts.length}`
    );
  }
  const provider = yield* MailProvider;
  const mailbox = provider.mailbox(toMailAccountId(account.id), "realtime");
  const profile = yield* mailbox.profile();
  const page = yield* mailbox.listPage({ pageSize: 50 });
  const headers = yield* mailbox.fetchMessages(page.providerMessageIds);
  yield* Console.log(`profile ${profile.email}`);
  for (const header of headers) {
    yield* Console.log(
      `${header.internalDate.toISOString()}  ${header.folder.padEnd(7)} ${header.from}  ${header.subject}`
    );
  }
  yield* Console.log(
    `headers ${headers.length}, quota units ${yield* (yield* GmailQuota).spent}`
  );
});

Effect.runPromise(probe.pipe(Effect.provide(ProbeLive)));
