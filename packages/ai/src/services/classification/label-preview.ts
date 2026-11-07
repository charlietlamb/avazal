import {
  type LabelPreview,
  type LabelPreviewMatch,
  SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail/ai";
import type { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { Effect, Order } from "effect";
import { displayName } from "../../domain/address";
import { LABEL_THRESHOLD } from "../../domain/labels/label-questions";
import { AiStore } from "../../repositories/ai-store";
import { LabelStore } from "../../repositories/labels/label-store";
import { classifyLabels } from "./classify-facts";
import { readFacts } from "./read-facts";

const PREVIEW_MESSAGES = 50;
const PREVIEW_CONCURRENCY = 5;
const PREVIEW_LABEL_ID = SmartLabelId.make("slbl_preview");

const byProbability = Order.reverse(
  Order.mapInput(Order.number, (match: LabelPreviewMatch) => match.probability)
);

const scoreMessage = (
  input: SmartLabelInput,
  message: { accountId: MailAccountId; messageId: MailMessageId }
) =>
  Effect.gen(function* () {
    const loaded = yield* (yield* AiStore).facts(
      message.accountId,
      message.messageId
    );
    if (!loaded) {
      return [];
    }
    const outcome = yield* classifyLabels(readFacts(loaded, []), {
      override: null,
      labels: [{ ...input, id: PREVIEW_LABEL_ID }],
      labelOverrides: new Map(),
    });
    return outcome.labels.map(
      ({ probability }): LabelPreviewMatch => ({
        messageId: loaded.message.id,
        threadId: loaded.threadId,
        subject: loaded.message.subject,
        from: displayName(parseAddress(loaded.message.fromAddress)),
        probability,
      })
    );
  });

export const previewLabel = (userId: string, input: SmartLabelInput) =>
  Effect.gen(function* () {
    const messages = yield* (yield* LabelStore).inbound(userId, {
      since: null,
      limit: PREVIEW_MESSAGES,
    });
    const scored = yield* Effect.forEach(
      messages,
      (message) => scoreMessage(input, message),
      { concurrency: PREVIEW_CONCURRENCY }
    );
    return {
      scanned: messages.length,
      matches: scored
        .flat()
        .filter((match) => match.probability >= LABEL_THRESHOLD)
        .sort(byProbability),
    } satisfies LabelPreview;
  });
