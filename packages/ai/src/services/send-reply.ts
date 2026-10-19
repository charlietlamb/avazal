import type { ProviderError } from "@avazal/mail/mail-provider";
import { Outbox } from "@avazal/mail/outbox";
import type {
  InvalidSendTime,
  MailboxNeedsReconnect,
} from "@avazal/mail/outbox-domain";
import { newMessageId, senderDomain } from "@avazal/mail/outgoing";
import { replyMessage, replyRecipients } from "@avazal/mail/reply";
import { SendAs } from "@avazal/mail/send-as";
import { aliasSender, replyAlias } from "@avazal/mail/send-as-domain";
import type { Session } from "@avazal/schema/mail";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail-ai";
import type { SendAccepted } from "@avazal/schema/outbox";
import { Array as Arr, Context, Effect, Layer } from "effect";
import {
  DraftConflict,
  GapsUnfilled,
  ReplyThreadNotFound,
} from "../domain/draft-errors";
import { sentAsSuggested } from "../domain/draft-text";
import { replyBlock } from "../domain/reply-guard";
import { DraftStore } from "../repositories/draft-store";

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

const make = Effect.gen(function* () {
  const store = yield* DraftStore;
  const outbox = yield* Outbox;
  const sendAs = yield* SendAs;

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
      const aliases = yield* sendAs.aliases(context.accountId);
      const alias = replyAlias(aliases, context.messages);
      const { to, cc } = replyRecipients(
        [context.owner.email, ...aliases.map(({ email }) => email)],
        context.messages
      );
      if (!Arr.isNonEmptyReadonlyArray(to)) {
        return yield* new ReplyThreadNotFound();
      }
      const from = aliasSender(alias, context.owner.name);
      const email = replyMessage({
        body: request.body,
        from,
        messageId: yield* newMessageId(senderDomain(from)),
        messages: context.messages,
        providerThreadId: context.providerThreadId,
        recipients: { to, cc },
        signature: alias.signature,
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
