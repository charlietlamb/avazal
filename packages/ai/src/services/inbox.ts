import { isFromOwner } from "@avazal/mail-rules/automated";
import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { InboxMailbox, type InboxPage } from "@avazal/schema/mail/api/inbox";
import { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";
import type { Session } from "@avazal/schema/principal";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { displayName } from "../domain/address";
import { CostWindowsConfig, windowStart } from "../domain/cost-windows";
import { sortProgress } from "../domain/sort-progress";
import { type InboxView, inboxRows, toThreadRow } from "../domain/thread-rows";
import { AiStore } from "../repositories/ai-store";
import { ComposeStore } from "../repositories/compose/compose-store";
import { contextMessages } from "../repositories/drafts/draft-context";
import { DraftStore } from "../repositories/drafts/draft-store";
import type { StoredMessage } from "../repositories/facts/message-facts";
import { makeThreadDraft } from "./drafts/thread-draft";

export interface InboxShape {
  readonly page: (
    session: Session,
    view: InboxView
  ) => Effect.Effect<InboxPage>;
  readonly thread: (
    viewer: Session,
    threadId: string
  ) => Effect.Effect<ThreadDetail | undefined>;
}

export class Inbox extends Context.Tag("@avazal/ai/Inbox")<
  Inbox,
  InboxShape
>() {}

const decodeReceived = Schema.decodeUnknownSync(
  Schema.Array(ReceivedAttachment)
);

export const InboxLive = Layer.effect(
  Inbox,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const composeStore = yield* ComposeStore;
    const draftStore = yield* DraftStore;
    const threadDraft = yield* makeThreadDraft;
    const windows = yield* CostWindowsConfig;
    const sortSince = (at: Date) => windowStart(at.getTime(), windows.model);

    const toMessage = (message: StoredMessage) => {
      const sender = parseAddress(message.fromAddress);
      return {
        id: MailMessageWireId.make(message.id),
        from: displayName(sender),
        fromEmail: sender.email,
        to: message.toAddress,
        cc: message.ccAddress,
        sentAt: message.internalDate,
        text: message.text ?? message.snippet,
        html: message.html,
        fromOwner: isFromOwner(message),
        attachments: decodeReceived(message.attachments),
      };
    };

    return Inbox.of({
      page: (session, view) =>
        Effect.gen(function* () {
          const at = yield* DateTime.nowAsDate;
          const since = sortSince(at);
          const { mailboxes, threads, composeDrafts } = yield* Effect.all(
            {
              mailboxes: store.mailboxes(session, since),
              threads: store.inboxThreads(session, since),
              composeDrafts: composeStore.count(session),
            },
            { concurrency: "unbounded" }
          );
          const { draftedThreads, needsReplyByMailbox, ...rows } = inboxRows(
            threads,
            view
          );
          return {
            mailboxes: mailboxes.map(
              ({ backfillCompletedAt, sorted, total, ...mailbox }) => ({
                ...mailbox,
                id: InboxMailbox.fields.id.make(mailbox.id),
                needsReply: needsReplyByMailbox.get(mailbox.id) ?? 0,
                sorting: sortProgress(
                  { ...mailbox, backfillCompletedAt, sorted, total },
                  at
                ),
              })
            ),
            ...rows,
            drafts: draftedThreads + composeDrafts,
          };
        }).pipe(
          Effect.withSpan("Inbox.page"),
          Effect.annotateLogs({
            organizationId: session.organizationId,
            folder: view.folder,
            mailbox: view.mailbox,
          })
        ),
      thread: (viewer, threadId) =>
        Effect.gen(function* () {
          const at = yield* DateTime.nowAsDate;
          const facts = yield* store.thread(viewer, threadId, sortSince(at));
          if (!facts) {
            return;
          }
          const [stored, card] = yield* Effect.all(
            [
              store.threadMessages(threadId),
              draftStore.card({ userId: viewer.userId, threadId }),
            ],
            { concurrency: "unbounded" }
          );
          const draft = yield* threadDraft(card, contextMessages(stored));
          return {
            thread: toThreadRow(facts),
            draft,
            messages: stored.map(toMessage),
          };
        }).pipe(
          Effect.withSpan("Inbox.thread"),
          Effect.annotateLogs({ threadId })
        ),
    });
  })
);
