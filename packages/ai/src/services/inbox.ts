import type {
  SenderOverrideRequest,
  ThreadDetail,
} from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { displayName } from "../domain/address";
import { CostWindowsConfig, windowStart } from "../domain/cost-windows";
import { isFromOwner } from "../domain/facts/stored-facts";
import { rescuedThreadIds, rescueSince } from "../domain/labels/spam-rescue";
import { waitingSince } from "../domain/labels/tabs";
import { sortProgress } from "../domain/sort-progress";
import {
  type InboxView,
  inboxRows,
  shownThreadRow,
  threadsInView,
} from "../domain/thread-rows";
import { AiStore } from "../repositories/ai-store";
import { ComposeStore } from "../repositories/compose/compose-store";
import { DraftStore } from "../repositories/drafts/draft-store";
import type { StoredMessage } from "../repositories/facts/message-facts";
import { LabelStore } from "../repositories/labels/label-store";
import { makeThreadDraft } from "./drafts/thread-draft";
import { AiQueue, enqueueAiJobs } from "./queue/ai-queue";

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
    const labelStore = yield* LabelStore;
    const composeStore = yield* ComposeStore;
    const draftStore = yield* DraftStore;
    const threadDraft = yield* makeThreadDraft;
    const queue = Layer.succeed(AiQueue, yield* AiQueue);
    const windows = yield* CostWindowsConfig;
    const sortSince = (at: Date) => windowStart(at.getTime(), windows.model);

    const toMessage = (message: StoredMessage) => {
      const sender = parseAddress(message.fromAddress);
      return {
        id: message.id,
        from: displayName(sender),
        fromEmail: sender.email,
        to: message.toAddress,
        cc: message.ccAddress,
        sentAt: message.internalDate,
        text: message.text ?? message.snippet,
        html: message.html,
        fromOwner: isFromOwner(message),
        deliveryFailures: [],
        attachments: decodeReceived(message.attachments),
      };
    };

    return Inbox.of({
      page: (session, view) =>
        Effect.gen(function* () {
          const at = yield* DateTime.nowAsDate;
          const since = sortSince(at);
          const { mailboxes, labels, threads, composeDrafts, rescued } =
            yield* Effect.all(
              {
                mailboxes: store.mailboxes(session, since),
                labels: labelStore.list(session),
                threads: store.inboxThreads(session, {
                  sentSince: waitingSince(at),
                  sortSince: since,
                }),
                composeDrafts: composeStore.count(session),
                rescued: store
                  .spamCandidates(session, rescueSince(at))
                  .pipe(
                    Effect.flatMap((candidates) =>
                      store.threadsIn(
                        session,
                        rescuedThreadIds(candidates, at),
                        since
                      )
                    )
                  ),
              },
              { concurrency: "unbounded" }
            );
          const { draftedThreads, ...rows } = inboxRows(
            threads,
            at,
            view,
            labels.map((label) => label.id)
          );
          const rescue = rescued.flatMap((facts) => {
            const row = shownThreadRow(facts, at);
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
              ? { threads: threadsInView(rescue, view) }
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
      thread: (viewer, threadId) =>
        Effect.gen(function* () {
          const at = yield* DateTime.nowAsDate;
          const facts = yield* store.thread(viewer, threadId, sortSince(at));
          if (!facts) {
            return;
          }
          const row = shownThreadRow(facts, at);
          if (row === null) {
            return;
          }
          const [stored, labelOverrides, draft] = yield* Effect.all(
            [
              store.threadMessages(threadId),
              labelStore.senderOverrides(facts.accountId, row.fromEmail),
              draftStore
                .context({ userId: viewer.userId, threadId })
                .pipe(Effect.flatMap(threadDraft)),
            ],
            { concurrency: "unbounded" }
          );
          const messages = stored.map(toMessage);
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
            now: yield* DateTime.nowAsDate,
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
