import { MemberAccounts, type MemberRef } from "@avazal/auth/member-lifecycle";
import { ChatDeletion, ChatDeletionLive } from "@avazal/chat/chat-deletion";
import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { DisconnectMailbox } from "@avazal/mail/disconnect-mailbox";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { ChatAccountId } from "@avazal/schema/chat-ids";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";

const decodeChatAccountIds = Schema.decodeUnknownSync(
  Schema.Array(ChatAccountId)
);

export const MemberAccountsLive = Layer.effect(
  MemberAccounts,
  Effect.gen(function* () {
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const disconnects = yield* DisconnectMailbox;
    const chat = yield* ChatDeletion;

    const activeChatAccounts = (member: MemberRef) =>
      Effect.promise(() =>
        db
          .select({ id: chatAccount.id })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.organizationId, member.organizationId),
              eq(chatAccount.userId, member.userId),
              eq(chatAccount.status, "active")
            )
          )
      ).pipe(
        Effect.map((rows) => decodeChatAccountIds(rows.map((row) => row.id)))
      );

    const deactivate = Effect.fn("MemberAccounts.deactivate")(
      function* (member: MemberRef) {
        const mail = yield* mailboxes.sendingMailboxes(member);
        yield* Effect.forEach(mail, (mailbox) =>
          disconnects.disconnect(mailbox.id)
        );
        const chatAccounts = yield* activeChatAccounts(member);
        yield* Effect.forEach(chatAccounts, chat.revokeAccount);
        yield* Effect.logInfo("member accounts deactivated").pipe(
          Effect.annotateLogs({
            mailboxes: mail.length,
            chatAccounts: chatAccounts.length,
          })
        );
      },
      (effect, member) =>
        Effect.annotateLogs(effect, {
          organizationId: member.organizationId,
          userId: member.userId,
        })
    );

    return MemberAccounts.of({ deactivate });
  })
).pipe(Layer.provide(ChatDeletionLive));
