import type { ProviderError } from "@avazal/mail/mail-provider";
import { Outbox } from "@avazal/mail/outbox";
import type {
  InvalidSendTime,
  MailboxNeedsReconnect,
} from "@avazal/mail/outbox-domain";
import { newMessageId, senderDomain } from "@avazal/mail/outgoing";
import { replyMessage, replyRecipients } from "@avazal/mail/reply";
import type { Session } from "@avazal/schema/mail";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail-ai";
import type { SendAccepted } from "@avazal/schema/outbox";
import { Recipient } from "@avazal/schema/recipient";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";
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
    SendAccepted,
    | ReplyThreadNotFound
    | GapsUnfilled
    | DraftConflict
    | MailboxNeedsReconnect
    | InvalidSendTime
    | ProviderError
  >;
}

export class ReplySender extends Context.Tag("@avazal/ai/ReplySender")<
  ReplySender,
  ReplySenderShape
>() {}

const ownerAddress = Schema.decodeUnknownOption(Recipient);

const make = Effect.gen(function* () {
  const store = yield* DraftStore;
  const outbox = yield* Outbox;
  const signatures = yield* MailSignatures;

  const reply = Effect.fn("ReplySender.reply")(
    function* (actor: Session, threadId: string, request: ReplyRequest) {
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
      const { to, cc } = replyRecipients(context.owner.email, context.messages);
      const from = ownerAddress(context.owner);
      if (!Arr.isNonEmptyReadonlyArray(to) || Option.isNone(from)) {
        return yield* new ReplyThreadNotFound();
      }
      const email = replyMessage({
        body: request.body,
        from: from.value,
        messageId: yield* newMessageId(senderDomain(from.value)),
        messages: context.messages,
        providerThreadId: context.providerThreadId,
        recipients: { to, cc },
        signature: yield* signatures.signature(context.accountId),
        subject: context.subject,
      });
      const edited = !sentAsSuggested(
        draft.status.draft.body,
        request.gapValues,
        request.body
      );
      return yield* outbox
        .enqueue(actor, {
          accountId: context.accountId,
          email,
          source: "draft",
          sourceId: draft.id,
          ...(request.sendAt === undefined ? {} : { sendAt: request.sendAt }),
          attach: (outboxId) =>
            store.attachOutbox({
              id: draft.id,
              messageId: draft.messageId,
              outboxId,
              body: request.body,
              edited,
            }),
        })
        .pipe(
          Effect.catchTag(
            "SourceBusy",
            () => new DraftConflict({ reason: "sending" })
          )
        );
    },
    (effect, actor, threadId, request) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        threadId,
        draftId: request.draftId,
      })
  );

  return ReplySender.of({ reply });
});

export const ReplySenderLive = Layer.effect(ReplySender, make);
