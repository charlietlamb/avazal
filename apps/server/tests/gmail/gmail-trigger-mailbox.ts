import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { account, mailMessage } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { issueFakeToken } from "@avazal/fakes/gmail/auth/issue-token";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { personOf } from "@avazal/ledger/schema/person-of";
import { bindGmail } from "@avazal/ledger/sources/gmail/gmail-connections";
import { Viewer } from "@avazal/ledger/store/viewer";
import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { symmetricEncrypt } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

export const createTriggerMailbox = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const auth = yield* Auth;
  const db = yield* Database;
  const ledger = yield* LedgerDatabase;
  const mailboxes = yield* MailAccounts;
  const { organizationId, userId } = yield* seedOrganization("gmail-ingest");
  const orgId = OrganizationId.make(organizationId);
  const person = personOf(userId);
  const now = yield* DateTime.nowAsDate;
  const oauthId = "gmail-ingest-grant";
  const scope = scopesFor(["mail"]).join(",");
  const token = yield* issueFakeToken(fake.tokenUrl);
  const [grant] = yield* Effect.promise(async () => {
    const { secretConfig: key } = await auth.$context;
    return db
      .insert(account)
      .values({
        id: oauthId,
        accountId: fake.subject,
        providerId: "gmail",
        userId,
        scope,
        accessToken: await symmetricEncrypt({ key, data: token }),
        createdAt: now,
        updatedAt: now,
      })
      .returning({ generation: account.gmailGrantGeneration });
  });
  const accountId = yield* mailboxes
    .create({
      id: MailAccountId.make("macc_gmail_ingest"),
      organizationId,
      userId,
      authAccountId: oauthId,
      provider: "gmail",
      email: fake.emailAddress,
      scope,
      now,
    })
    .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
  yield* bindGmail(
    ledger,
    { orgId, person, userId },
    { id: accountId, email: fake.emailAddress },
    now
  );
  const receipt = (providerMessageId: string) =>
    Effect.promise(() =>
      db
        .select({
          generation: mailMessage.gmailAddedGrantGeneration,
          historyId: mailMessage.gmailAddedHistoryId,
        })
        .from(mailMessage)
        .where(
          and(
            eq(mailMessage.accountId, accountId),
            eq(mailMessage.providerMessageId, providerMessageId)
          )
        )
    );
  return {
    orgId,
    accountId,
    generation: grant?.generation,
    receipt,
    asOwner: Effect.provideService(Viewer, {
      orgId,
      principal: userId,
      person,
      session: true,
    }),
  };
});
