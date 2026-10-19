import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import { newMessageId, senderDomain } from "@avazal/mail/outgoing";
import { replyMessage, replyRecipients } from "@avazal/mail/reply";
import type { Session } from "@avazal/schema/mail";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail-ai";
import { Recipient } from "@avazal/schema/recipient";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  DraftConflict,
  GapsUnfilled,
  ReplyThreadNotFound,
} from "../domain/draft-errors";
import { sentAsSuggested } from "../domain/draft-text";
import { replyBlock } from "../domain/reply-guard";
import { DraftStore } from "../repositories/draft-store";
import { MailSignatures } from "./mail-signatures";

export interface ReplySenderShape {
  readonly reply: (
    actor: Session,
    threadId: string,
    request: ReplyRequest
  ) => Effect.Effect<
    void,
    ReplyThreadNotFound | GapsUnfilled | DraftConflict | ProviderError
  >;
}

export class ReplySender extends Context.Tag("@avazal/ai/ReplySender")<
  ReplySender,
  ReplySenderShape
>() {}

const SEND_LEASE = Duration.minutes(2);

const ownerAddress = Schema.decodeUnknownOption(Recipient);

export const ReplySenderLive = Layer.effect(
  ReplySender,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const provider = yield* MailProvider;
    const signatures = yield* MailSignatures;

    const reply = (actor: Session, threadId: string, request: ReplyRequest) =>
      Effect.gen(function* () {
        const context = yield* store.context({
          userId: actor.userId,
          threadId,
        });
        const draft = context?.draft;
        if (context === undefined || draft?.id !== request.draftId) {
          return yield* new ReplyThreadNotFound();
        }
        const blocked = replyBlock(draft, context.messages);
        if (blocked !== undefined || draft.status._tag !== "Ready") {
          return yield* new DraftConflict({ reason: blocked ?? "closed" });
        }
        const unfilled = new Set(gapTokenIds(request.body)).size;
        if (unfilled > 0) {
          return yield* new GapsUnfilled({ gaps: unfilled });
        }
        const { to, cc } = replyRecipients(
          context.owner.email,
          context.messages
        );
        const from = ownerAddress(context.owner);
        if (!Arr.isNonEmptyReadonlyArray(to) || Option.isNone(from)) {
          return yield* new ReplyThreadNotFound();
        }
        const signature = yield* signatures.signature(context.accountId);
        const messageId = yield* newMessageId(senderDomain(from.value));
        const claimedAt = new Date(yield* Clock.currentTimeMillis);
        const claimed = yield* store.claimSend({
          id: draft.id,
          messageId: draft.messageId,
          claimedAt,
          staleBefore: new Date(
            claimedAt.getTime() - Duration.toMillis(SEND_LEASE)
          ),
        });
        if (!claimed) {
          return yield* new DraftConflict({ reason: "sending" });
        }
        yield* provider
          .mailbox(context.accountId, "realtime")
          .send(
            replyMessage({
              body: request.body,
              from: from.value,
              messageId,
              messages: context.messages,
              providerThreadId: context.providerThreadId,
              recipients: { to, cc },
              signature,
              subject: context.subject,
            })
          )
          .pipe(Effect.tapError(() => store.releaseSend(draft.id, claimedAt)));
        yield* store.finishSend({
          draft,
          claimedAt,
          status: {
            _tag: "Sent",
            edited: !sentAsSuggested(
              draft.status.draft.body,
              request.gapValues,
              request.body
            ),
          },
          now: new Date(yield* Clock.currentTimeMillis),
        });
      }).pipe(
        Effect.withSpan("ReplySender.reply"),
        Effect.annotateLogs({
          organizationId: actor.organizationId,
          threadId,
          draftId: request.draftId,
        })
      );

    return ReplySender.of({ reply });
  })
);
