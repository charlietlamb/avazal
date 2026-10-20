import { SecretBox, type SecretBoxError } from "@avazal/auth/secret-box";
import { toMailAccountId } from "@avazal/mail/account";
import type { Transient } from "@avazal/mail/errors";
import { ReceivedAttachment } from "@avazal/schema/attachment";
import type { InboxPage, Session } from "@avazal/schema/mail";
import type {
  SenderOverrideRequest,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { parseAddress } from "@avazal/schema/recipient";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { displayName } from "../domain/address";
import { CostWindowsConfig, windowStart } from "../domain/cost-windows";
import { sortProgress } from "../domain/sort-progress";
import { isFromOwner } from "../domain/stored-facts";
import { waitingSince } from "../domain/tabs";
import { type InboxView, inboxRows, toThreadRow } from "../domain/thread-rows";
import { AiStore } from "../repositories/ai-store";
import { ComposeStore } from "../repositories/compose-store";
import { DraftStore } from "../repositories/draft-store";
import { LabelStore } from "../repositories/label-store";
import type { StoredMessage } from "../repositories/message-facts";
import { AiQueue, enqueueAiJobs } from "./ai-queue";
import { makeThreadDraft } from "./thread-draft";

export interface InboxShape {
  readonly page: (
    session: Session,
    view: InboxView
  ) => Effect.Effect<InboxPage>;
  readonly setSenderOverride: (
    owner: Session,
    senderEmail: string,
    request: SenderOverrideRequest
  ) => Effect.Effect<boolean, Transient>;
  readonly thread: (
    organizationId: string,
    threadId: string
  ) => Effect.Effect<ThreadDetail | undefined, SecretBoxError>;
}

export class Inbox extends Context.Tag("@avazal/ai/Inbox")<
  Inbox,
  InboxShape
>() {}

const SKIPPED_AS = { _tag: "Move", tab: "updates" } as const;

const decodeReceived = Schema.decodeUnknownSync(
  Schema.Array(ReceivedAttachment)
);

export const InboxLive = Layer.effect(
  Inbox,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const labelStore = yield* LabelStore;
    const composeStore = yield* ComposeStore;
    const box = yield* SecretBox;
    const draftStore = yield* DraftStore;
    const threadDraft = yield* makeThreadDraft;
    const queue = Layer.succeed(AiQueue, yield* AiQueue);
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));
    const windows = yield* CostWindowsConfig;
    const sortSince = (at: Date) => windowStart(at.getTime(), windows.model);

    const toMessage = (message: StoredMessage) =>
      Effect.gen(function* () {
        const sender = parseAddress(message.fromAddress);
        return {
          id: message.id,
          from: displayName(sender),
          fromEmail: sender.email,
          to: message.toAddress,
          cc: message.ccAddress,
          sentAt: message.internalDate,
          text:
            message.sealedText === null
              ? message.snippet
              : yield* box.open(message.sealedText),
          html:
            message.sealedHtml === null
              ? null
              : yield* box.open(message.sealedHtml),
          fromOwner: isFromOwner(message),
          deliveryFailures: [],
          attachments: decodeReceived(message.attachments ?? []),
        };
      });

    return Inbox.of({
      page: (session, view) =>
        Effect.gen(function* () {
          const at = yield* now;
          const mailboxes = yield* store.mailboxes(
            session.organizationId,
            sortSince(at)
          );
          const labels = yield* labelStore.list(session);
          const threads = yield* store.inboxThreads(session.organizationId, {
            sentSince: waitingSince(at),
            sortSince: sortSince(at),
          });
          const { draftedThreads, ...rows } = inboxRows(
            threads,
            at,
            view,
            labels.map((label) => label.id)
          );
          const composeDrafts = yield* composeStore.count(session);
          const rescue = (yield* store.rescueThreads(
            session.organizationId,
            at,
            sortSince(at)
          )).flatMap((facts) => {
            const row =
              toThreadRow(facts, at) ??
              toThreadRow({ ...facts, override: SKIPPED_AS }, at);
            return row === null ? [] : [row];
          });
          return {
            mailboxes: mailboxes.map(
              ({ backfillCompletedAt, sorted, total, ...mailbox }) => ({
                ...mailbox,
                sorting: sortProgress(
                  { ...mailbox, backfillCompletedAt, sorted, total },
                  at
                ),
              })
            ),
            labels,
            ...rows,
            ...(view.folder === "rescue"
              ? { threads: rescue.slice(0, view.limit) }
              : {}),
            drafts: draftedThreads + composeDrafts,
            rescue: rescue.length,
          };
        }).pipe(
          Effect.withSpan("Inbox.page"),
          Effect.annotateLogs({
            organizationId: session.organizationId,
            labelId: view.label,
            folder: view.folder,
          })
        ),
      thread: (organizationId, threadId) =>
        Effect.gen(function* () {
          const at = yield* now;
          const facts = yield* store.thread(
            organizationId,
            threadId,
            sortSince(at)
          );
          if (!facts) {
            return;
          }
          const row = (toThreadRow(facts, at) ??
            toThreadRow({ ...facts, override: SKIPPED_AS }, at)) as ThreadRow;
          const messages = yield* Effect.forEach(
            yield* store.threadMessages(threadId),
            toMessage
          );
          const labelOverrides = yield* labelStore.senderOverrides(
            facts.accountId,
            row.fromEmail
          );
          const draft = yield* threadDraft(
            yield* draftStore.context({ organizationId, threadId })
          );
          return {
            thread: row,
            draft,
            sender: {
              email: row.fromEmail,
              override: facts.override,
              labelOverrides: [...labelOverrides]
                .map(([labelId, mode]) => ({ labelId, mode }))
                .sort((a, b) => a.labelId.localeCompare(b.labelId)),
            },
            messages,
          };
        }).pipe(
          Effect.withSpan("Inbox.thread"),
          Effect.annotateLogs({ threadId })
        ),
      setSenderOverride: (owner, senderEmail, request) =>
        Effect.gen(function* () {
          const organizationId = yield* store.accountOrganization(
            owner,
            request.accountId
          );
          if (organizationId === undefined) {
            return false;
          }
          const accountId = toMailAccountId(request.accountId);
          const email = senderEmail.trim().toLowerCase();
          yield* store.writeOverride({
            organizationId,
            accountId,
            senderEmail: email,
            action: request.override,
            now: yield* now,
          });
          const messageIds = yield* store.latestInboundFromSender(
            accountId,
            email
          );
          yield* enqueueAiJobs(
            messageIds.map((messageId) => ({
              _tag: "Classify" as const,
              accountId,
              messageId,
            }))
          ).pipe(Effect.provide(queue));
          return true;
        }).pipe(
          Effect.withSpan("Inbox.setSenderOverride"),
          Effect.annotateLogs({ accountId: request.accountId })
        ),
    });
  })
);
