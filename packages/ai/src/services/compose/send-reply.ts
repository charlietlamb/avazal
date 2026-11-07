import type { AttachmentRejection } from "@avazal/mail/domain/attachment";
import type { SendRefused, SendUnconfirmed } from "@avazal/mail/domain/errors";
import {
  newMessageId,
  type OutgoingEmail,
  senderDomain,
} from "@avazal/mail/domain/mime/outgoing";
import type {
  InvalidSendTime,
  MailboxNeedsReconnect,
} from "@avazal/mail/domain/outbox/outbox";
import { aliasSender, replyAlias } from "@avazal/mail/domain/outbox/send-as";
import { replyMessage } from "@avazal/mail/domain/replies/reply";
import { chosenRecipients } from "@avazal/mail/domain/replies/reply-recipients";
import type { ProviderError } from "@avazal/mail/ports/mail-provider";
import { SendGuard } from "@avazal/mail/ports/send-guard";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import { gapTokenIds, type ReplyRequest } from "@avazal/schema/mail/ai";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { SendAccepted } from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Either, Layer } from "effect";
import {
  DraftConflict,
  GapsUnfilled,
  ReplyRecipientsInvalid,
  ReplyThreadNotFound,
} from "../../domain/drafts/draft-errors";
import { sentAsSuggested } from "../../domain/drafts/draft-text";
import { replyBlock } from "../../domain/replies/reply-guard";
import { DraftStore } from "../../repositories/drafts/draft-store";

export interface ReplyPreview {
  readonly accountId: MailAccountId;
  readonly email: OutgoingEmail;
  readonly takenSlots: readonly string[];
}

export interface ReplySenderShape {
  readonly preview: (
    actor: Session,
    threadId: string,
    request: ReplyRequest
  ) => Effect.Effect<
    ReplyPreview,
    | ReplyThreadNotFound
    | ReplyRecipientsInvalid
    | GapsUnfilled
    | DraftConflict
    | ProviderError
  >;
  readonly reply: (
    actor: Session,
    threadId: string,
    request: ReplyRequest
  ) => Effect.Effect<
    SendAccepted,
    | ReplyThreadNotFound
    | ReplyRecipientsInvalid
    | GapsUnfilled
    | DraftConflict
    | MailboxNeedsReconnect
    | InvalidSendTime
    | SendRefused
    | SendUnconfirmed
    | AttachmentRejection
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
  const guard = yield* SendGuard;

  const build = (actor: Session, threadId: string, request: ReplyRequest) =>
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
      const recipients = chosenRecipients(request.recipients);
      if (Either.isLeft(recipients)) {
        return yield* new ReplyRecipientsInvalid({ invalid: recipients.left });
      }
      const aliases = yield* sendAs.aliases(context.accountId);
      const alias = replyAlias(aliases, context.messages);
      const from = aliasSender(alias, context.owner.name);
      const email = replyMessage({
        body: request.body,
        from,
        messageId: yield* newMessageId(senderDomain(from)),
        messages: context.messages,
        providerThreadId: context.providerThreadId,
        recipients: recipients.right,
        signature: alias.signature,
        subject: context.subject,
        attachments: request.attachments ?? [],
      });
      const edited = !sentAsSuggested(
        draft.status.draft.body,
        request.gapValues,
        request.body
      );
      return { accountId: context.accountId, draft, email, edited };
    });

  const preview = Effect.fn("ReplySender.preview")(
    function* (actor: Session, threadId: string, request: ReplyRequest) {
      const { accountId, draft, email } = yield* build(
        actor,
        threadId,
        request
      );
      return {
        accountId,
        email,
        takenSlots: (draft.proposedSlots?.taken ?? [])
          .map((slot) => slot.label)
          .filter((label) => request.body.includes(label)),
      };
    },
    (effect, actor, threadId) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        threadId,
      })
  );

  const reply = Effect.fn("ReplySender.reply")(
    function* (actor: Session, threadId: string, request: ReplyRequest) {
      const { accountId, draft, email, edited } = yield* build(
        actor,
        threadId,
        request
      );
      const acknowledged = request.acknowledged ?? [];
      yield* guard.review(actor, {
        accountId,
        email,
        acknowledged,
        timeZone: request.timeZone,
      });
      return yield* outbox
        .enqueue(actor, {
          accountId,
          acknowledged,
          email,
          source: "draft",
          sourceId: draft.id,
          ...(request.sendAt === undefined ? {} : { sendAt: request.sendAt }),
          attach: (outboxId) =>
            store.attachOutbox({
              accountId: draft.accountId,
              id: draft.id,
              messageId: draft.messageId,
              outboxId,
              body: request.body,
              attachments: request.attachments ?? [],
              recipients: request.recipients,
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

  return ReplySender.of({ preview, reply });
});

export const ReplySenderLive = Layer.effect(ReplySender, make);
