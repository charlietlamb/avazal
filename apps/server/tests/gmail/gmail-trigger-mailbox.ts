import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { account, mailMessage } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { issueFakeToken } from "@avazal/fakes/gmail/auth/issue-token";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { OrganizationId, TriggerId } from "@avazal/ledger/schema/ids";
import { personOf } from "@avazal/ledger/schema/person-of";
import {
  GMAIL_RESULT,
  LedgerTriggerDraft,
} from "@avazal/ledger/schema/trigger";
import { bindGmail } from "@avazal/ledger/sources/gmail/gmail-connections";
import { GmailFeed } from "@avazal/ledger/sources/gmail/gmail-feed";
import { Viewer } from "@avazal/ledger/store/viewer";
import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { symmetricEncrypt } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect, Schema } from "effect";
import { hashedId } from "../../../../packages/ledger/src/store/event-version";
import { gmailArmOf } from "../../../../packages/ledger/src/triggers/store/gmail-arming";
import { insertTrigger } from "../../../../packages/ledger/src/triggers/store/trigger-repository";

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
  const viewer = { orgId, principal: userId, person, session: true };
  const armLegacyTrigger = Effect.gen(function* () {
    const feed = yield* GmailFeed;
    const gmailArm = yield* gmailArmOf(ledger, feed, viewer, accountId);
    const id = TriggerId.make(hashedId("trg", orgId, accountId));
    const armedAt = yield* DateTime.nowAsDate;
    if (
      gmailArm === undefined ||
      !(yield* insertTrigger(ledger, orgId, {
        draft: Schema.decodeUnknownSync(LedgerTriggerDraft)({
          name: "Gmail arrives",
          scope: "personal",
          when: { sources: [{ _tag: "GmailReceived", mailboxId: accountId }] },
          prompt: GMAIL_RESULT,
          routes: [{ _tag: "InAvazal" }],
        }),
        enabled: true,
        gmailArm,
        id,
        now: armedAt,
        ownerId: person,
      }))
    ) {
      return yield* Effect.dieMessage("Could not arm legacy Gmail trigger");
    }
    return id;
  });
  return {
    orgId,
    accountId,
    generation: grant?.generation,
    receipt,
    armLegacyTrigger,
    asOwner: Effect.provideService(Viewer, viewer),
  };
});
