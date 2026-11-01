import { AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfigLive } from "@avazal/auth/config";
import { ConnectionsLive } from "@avazal/auth/connections";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/member-lifecycle";
import { OrganizationBrand } from "@avazal/auth/organization-brand";
import { OrganizationDeletion } from "@avazal/auth/organization-deletion";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { BillingOff } from "@avazal/billing/billing";
import { CryptoLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { mailAccount } from "@avazal/db/schema";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { toMailAccountId } from "@avazal/mail/account";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailProvider } from "@avazal/mail/mail-provider";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { FetchHttpClient } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { GmailConfigLive } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuota, GmailQuotaLive } from "../src/quota";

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
          Layer.succeed(OrganizationSeeder, { seed: async () => undefined }),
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
  Layer.provideMerge(CryptoLive),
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
