import { Database } from "@avazal/db/client";
import { account, mailAccount } from "@avazal/db/schema";
import { ConnectedMailbox } from "@avazal/schema/mail/settings";
import type { Session } from "@avazal/schema/principal";
import { grantsOf } from "@avazal/schema/providers/capability";
import { and, asc, eq, ne } from "drizzle-orm";
import { Effect } from "effect";

type Db = typeof Database.Service;

const ownedBy = (owner: Session) =>
  and(
    eq(mailAccount.organizationId, owner.organizationId),
    eq(mailAccount.userId, owner.userId)
  );

const storedMailboxes = (db: Db, owner: Session) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      provider: mailAccount.provider,
      status: mailAccount.status,
      statusReason: mailAccount.statusReason,
      scope: mailAccount.scope,
      providerId: account.providerId,
      providerAccountId: account.accountId,
    })
    .from(mailAccount)
    .leftJoin(account, eq(account.id, mailAccount.authAccountId))
    .where(and(ownedBy(owner), ne(mailAccount.status, "Disconnected")))
    .orderBy(asc(mailAccount.createdAt));

export const ownedMailboxes = Effect.gen(function* () {
  const db = yield* Database;
  return (owner: Session): Effect.Effect<readonly ConnectedMailbox[]> =>
    Effect.promise(() => storedMailboxes(db, owner)).pipe(
      Effect.map((rows) =>
        rows.map(({ providerId, providerAccountId, scope, ...mailbox }) => ({
          ...mailbox,
          id: ConnectedMailbox.fields.id.make(mailbox.id),
          connection:
            providerId && providerAccountId
              ? { providerId, accountId: providerAccountId }
              : null,
          grants: grantsOf(scope),
        }))
      )
    );
});
