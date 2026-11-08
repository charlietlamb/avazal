import type { SmartLabelId } from "@avazal/schema/mail/ai";
import {
  type MailAccountId,
  type MailMessageId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect } from "effect";
import {
  LabelNotFound,
  ThreadNotFound,
} from "../../domain/labels/label-errors";
import { AiStore } from "../../repositories/ai-store";
import { LabelStore } from "../../repositories/labels/label-store";
import { enqueueAiJobs } from "../queue/ai-queue";

export const enqueueLabelsOnly = (
  messages: readonly { accountId: MailAccountId; messageId: MailMessageId }[]
) =>
  enqueueAiJobs(
    messages.map((message) => ({
      _tag: "Classify" as const,
      ...message,
      labelsOnly: true,
    }))
  );

const threadSender = (
  owner: Session,
  threadId: string,
  labelId: SmartLabelId
) =>
  Effect.gen(function* () {
    const labels = yield* LabelStore;
    const owned = yield* labels.list(owner);
    if (!owned.some((label) => label.id === labelId)) {
      return yield* new LabelNotFound();
    }
    const thread = yield* (yield* AiStore).thread(
      owner,
      threadId,
      new Date(yield* Clock.currentTimeMillis)
    );
    const account =
      thread === undefined
        ? undefined
        : yield* labels.forAccount(thread.accountId);
    if (!(thread && account?.owner.userId === owner.userId)) {
      return yield* new ThreadNotFound();
    }
    return {
      accountId: toMailAccountId(thread.accountId),
      labelId,
      senderEmail: parseAddress(thread.counterpart).email,
    };
  });

export const applyThreadLabel = (
  owner: Session,
  threadId: string,
  labelId: SmartLabelId,
  apply: boolean | null
) =>
  Effect.gen(function* () {
    const labels = yield* LabelStore;
    const sender = yield* threadSender(owner, threadId, labelId);
    if (apply === null) {
      const messageIds = yield* labels.clearSenderLabel(sender);
      yield* enqueueLabelsOnly(
        messageIds.map((messageId) => ({
          accountId: sender.accountId,
          messageId,
        }))
      );
      return;
    }
    yield* labels.writeSenderLabel({
      ...sender,
      organizationId: owner.organizationId,
      mode: apply ? "always" : "never",
      now: new Date(yield* Clock.currentTimeMillis),
    });
  });
