import { MemberAccounts, type MemberRef } from "@avazal/auth/member-lifecycle";
import { ChatDisconnect } from "@avazal/chat-sync/chat-disconnect";
import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { ChatAccountId } from "@avazal/schema/chat-ids";
import { and, eq, ne } from "drizzle-orm";
import { Clock, Effect, Layer, Schema } from "effect";

const decodeChatAccountIds = Schema.decodeUnknownSync(
  Schema.Array(ChatAccountId)
);

export const MemberAccountsLive = Layer.effect(
  MemberAccounts,
  Effect.gen(function* () {
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const chat = yield* ChatDisconnect;

    const connectedChatAccounts = (member: MemberRef) =>
      Effect.promise(() =>
        db
          .select({ id: chatAccount.id })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.organizationId, member.organizationId),
              eq(chatAccount.userId, member.userId),
              ne(chatAccount.status, "revoked")
            )
          )
      ).pipe(
        Effect.map((rows) => decodeChatAccountIds(rows.map((row) => row.id)))
      );

    const deactivate = Effect.fn("MemberAccounts.deactivate")(
      function* (member: MemberRef) {
        const now = new Date(yield* Clock.currentTimeMillis);
        const mail = yield* mailboxes.sendingMailboxes(member);
        yield* Effect.forEach(mail, (mailbox) =>
          mailboxes.applySignal(mailbox.id, { _tag: "Disconnect" }, now)
        );
        const chatAccounts = yield* connectedChatAccounts(member);
        yield* Effect.forEach(chatAccounts, chat.disconnect);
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
);
