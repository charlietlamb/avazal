import {
  MemberAccounts,
  type MemberRef,
} from "@avazal/auth/membership/member-lifecycle";
import { connectedChatAccounts } from "@avazal/chat-sync/repositories/member-chat-accounts";
import { ChatDisconnect } from "@avazal/chat-sync/services/connections/chat-disconnect";
import { Database } from "@avazal/db/client";
import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { DisconnectMailbox } from "@avazal/mail/services/mailboxes/disconnect-mailbox";
import { Effect, Layer } from "effect";

export const MemberAccountsLive = Layer.effect(
  MemberAccounts,
  Effect.gen(function* () {
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const disconnects = yield* DisconnectMailbox;
    const chat = yield* ChatDisconnect;

    const deactivate = Effect.fn("MemberAccounts.deactivate")(
      function* (member: MemberRef) {
        const mail = yield* mailboxes.sendingMailboxes(member);
        yield* Effect.forEach(mail, (mailbox) =>
          disconnects.disconnect(mailbox.id)
        );
        const chatAccounts = yield* connectedChatAccounts(member).pipe(
          Effect.provideService(Database, db)
        );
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
