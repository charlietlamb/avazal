import { Database } from "@avazal/db/client";
import { account, mailAccount, member } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { hasCapability } from "@avazal/schema/providers/capability";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { DateTime, Effect, Option, Schema } from "effect";
import { SyncCursor } from "../../domain/cursor";
import { MailProvider } from "../../ports/mail-provider";
import { gmailGrant } from "../../repositories/sync/gmail-grant";
import { ownedBy } from "../../repositories/viewer";

const decodeCursor = Schema.decodeUnknownOption(SyncCursor);

const eligibleMailbox = Effect.fn("GmailArmBoundary.eligibleMailbox")(
  function* (owner: Session, accountId: MailAccountId) {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          email: mailAccount.email,
          oauthId: account.id,
          providerAccountId: account.accountId,
          credentialVersion: account.gmailCredentialVersion,
          grantGeneration: account.gmailGrantGeneration,
          mailboxScope: mailAccount.scope,
          grantScope: account.scope,
          cursor: mailAccount.syncCursor,
          updatedAt: mailAccount.updatedAt,
        })
        .from(mailAccount)
        .innerJoin(account, gmailGrant)
        .innerJoin(
          member,
          and(
            eq(member.userId, mailAccount.userId),
            eq(member.organizationId, mailAccount.organizationId)
          )
        )
        .where(
          and(
            ownedBy(owner),
            eq(mailAccount.id, accountId),
            eq(mailAccount.provider, "gmail"),
            eq(mailAccount.status, "Live"),
            isNull(mailAccount.disconnectStartedAt),
            isNotNull(mailAccount.backfillCompletedAt)
          )
        )
        .limit(1)
    );
    if (
      !(
        row?.email &&
        row.grantGeneration &&
        row.credentialVersion &&
        hasCapability(row.mailboxScope, "mail") &&
        hasCapability(row.grantScope, "mail")
      )
    ) {
      return;
    }
    const cursor = Option.getOrUndefined(decodeCursor(row.cursor));
    if (cursor?._tag === "Gmail" && cursor.historyId > 0n) {
      return {
        email: row.email.toLowerCase(),
        grantGeneration: row.grantGeneration,
        oauthId: row.oauthId,
        providerAccountId: row.providerAccountId,
        credentialVersion: row.credentialVersion,
        historyId: cursor.historyId,
        statusChangedAt: row.updatedAt.getTime(),
      };
    }
  }
);

export const readGmailArmBoundary = Effect.fn("GmailArmBoundary.read")(
  function* (owner: Session, accountId: MailAccountId) {
    const before = yield* eligibleMailbox(owner, accountId);
    if (!before) {
      return;
    }
    const provider = yield* MailProvider;
    const { email, cursor } = yield* provider
      .mailbox(accountId, "realtime")
      .profile({
        ref: {
          accountId: before.providerAccountId,
          providerId: "gmail",
          userId: owner.userId,
        },
        pin: { rowId: before.oauthId, version: before.credentialVersion },
      });
    const notBefore = yield* DateTime.nowAsDate;
    if (
      email.toLowerCase() !== before.email ||
      cursor._tag !== "Gmail" ||
      cursor.historyId < before.historyId
    ) {
      return;
    }
    const after = yield* eligibleMailbox(owner, accountId);
    if (
      after?.oauthId !== before.oauthId ||
      after.grantGeneration !== before.grantGeneration ||
      after.credentialVersion !== before.credentialVersion ||
      after.email !== before.email ||
      cursor.historyId < after.historyId ||
      after.statusChangedAt !== before.statusChangedAt
    ) {
      return;
    }
    return {
      accountId,
      email: after.email,
      oauthId: after.oauthId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      grantGeneration: before.grantGeneration,
      credentialVersion: after.credentialVersion,
      historyId: cursor.historyId,
      notBefore,
    };
  }
);
