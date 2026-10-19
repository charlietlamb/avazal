import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import type { Session } from "@avazal/schema/mail";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail-ai";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import {
  DraftConflict,
  GapsUnfilled,
  ReplyThreadNotFound,
} from "../domain/draft-errors";
import { sentAsSuggested } from "../domain/draft-text";
import { replyRecipients } from "../domain/recipients";
import { replyBlock } from "../domain/reply-guard";
import { replyMessage } from "../domain/reply-message";
import { DraftStore } from "../repositories/draft-store";
import { MailSignatures } from "./mail-signatures";

export interface ReplySenderShape {
  readonly reply: (
    session: Session,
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

export const ReplySenderLive = Layer.effect(
  ReplySender,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const provider = yield* MailProvider;
    const signatures = yield* MailSignatures;

    const reply = (session: Session, threadId: string, request: ReplyRequest) =>
      Effect.gen(function* () {
        const context = yield* store.context({
          userId: session.userId,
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
        const recipients = replyRecipients(
          context.owner.email,
          context.messages
        );
        if (recipients.to.length === 0) {
          return yield* new ReplyThreadNotFound();
        }
        const signature = yield* signatures.signature(context.accountId);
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
              messages: context.messages,
              providerThreadId: context.providerThreadId,
              recipients,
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
        Effect.annotateLogs({ threadId, draftId: request.draftId })
      );

    return ReplySender.of({ reply });
  })
);
