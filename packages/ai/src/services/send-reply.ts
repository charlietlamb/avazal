import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import type { Session } from "@avazal/schema/mail";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail-ai";
import { Clock, Context, Effect, Layer } from "effect";
import { GapsUnfilled, ReplyThreadNotFound } from "../domain/draft-errors";
import { sentAsSuggested } from "../domain/draft-text";
import { isOpen } from "../domain/draft-write";
import { replyRecipients } from "../domain/recipients";
import { replyMessage } from "../domain/reply-message";
import type { DraftContext } from "../repositories/draft-context";
import { DraftStore } from "../repositories/draft-store";
import { MailSignatures } from "./mail-signatures";

export interface ReplySenderShape {
  readonly reply: (
    session: Session,
    threadId: string,
    request: ReplyRequest
  ) => Effect.Effect<void, ReplyThreadNotFound | GapsUnfilled | ProviderError>;
}

export class ReplySender extends Context.Tag("@avazal/ai/ReplySender")<
  ReplySender,
  ReplySenderShape
>() {}

export const ReplySenderLive = Layer.effect(
  ReplySender,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const provider = yield* MailProvider;
    const signatures = yield* MailSignatures;

    const recordOutcome = (context: DraftContext, request: ReplyRequest) =>
      Effect.gen(function* () {
        const draft = context.draft;
        if (draft === undefined || !isOpen(draft.status)) {
          return;
        }
        yield* store.writeStatus({
          id: draft.id,
          from: ["Ready", "Stale"],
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
      });

    const reply = (session: Session, threadId: string, request: ReplyRequest) =>
      Effect.gen(function* () {
        const context = yield* store.context({
          organizationId: session.organizationId,
          threadId,
        });
        if (context === undefined) {
          return yield* new ReplyThreadNotFound();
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
        yield* provider.mailbox(context.accountId, "realtime").send(
          replyMessage({
            body: request.body,
            messages: context.messages,
            providerThreadId: context.providerThreadId,
            recipients,
            signature,
            subject: context.subject,
          })
        );
        yield* recordOutcome(context, request);
      }).pipe(
        Effect.withSpan("ReplySender.reply"),
        Effect.annotateLogs({ threadId })
      );

    return ReplySender.of({ reply });
  })
);
