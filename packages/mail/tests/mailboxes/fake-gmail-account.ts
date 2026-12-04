import { Database } from "@avazal/db/client";
import { account, mailEvent } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { issueFakeToken } from "@avazal/fakes/gmail/auth/issue-token";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailAccountId } from "@avazal/schema/mail/events";
import { asc, eq } from "drizzle-orm";
import { Effect } from "effect";
import { MailAccounts } from "../../src/repositories/accounts/mail-accounts";

const EPOCH = new Date(0);

export interface FakeGmailGrant {
  readonly grant: (sub: string, token: string) => void;
  readonly signalsAt?: Date;
}

export const connectFakeGmailAccount = (
  slug: string,
  { grant, signalsAt = EPOCH }: FakeGmailGrant
) =>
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
        createdAt: EPOCH,
        updatedAt: EPOCH,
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
        now: EPOCH,
      })
      .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
      yield* mailboxes.applySignal(accountId, { _tag: signal }, signalsAt);
    }
    grant(sub, yield* issueFakeToken(fake.tokenUrl));
    return { accountId, organizationId, userId, sub };
  });

export const mailEventsOf = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          seq: mailEvent.seq,
          type: mailEvent.type,
          payload: mailEvent.payload,
        })
        .from(mailEvent)
        .where(eq(mailEvent.accountId, accountId))
        .orderBy(asc(mailEvent.seq))
    )
  );
