import { BillingOff } from "@avazal/billing/ports/billing";
import { ContactProjectionLive } from "@avazal/contacts/services/contact-projection";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { ProviderUnavailable } from "@avazal/mail/domain/errors";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer } from "effect";
import { AiStoreLive } from "../../src/repositories/ai-store";
import { AmbientLabelsLive } from "../../src/repositories/ambient/ambient-labels";
import { ComposeStoreLive } from "../../src/repositories/compose/compose-store";
import { DraftStoreLive } from "../../src/repositories/drafts/draft-store";
import {
  Classifier,
  ClassifierLive,
} from "../../src/services/classification/classify";
import { DraftTriggerLive } from "../../src/services/drafts/draft-trigger";
import { InboxLive } from "../../src/services/inbox";
import { makeJevMemory } from "../../src/services/jev/jev-memory";
import { TestAiQueue } from "../../src/services/queue/test-ai-queue";

type Script = Readonly<Record<string, Readonly<Record<string, number>>>>;

let script: Script = {};

export const scriptJev = (next: Script) => {
  script = next;
};

export const jev = makeJevMemory((request) => {
  const subject = (request.state as { email: { subject: string } }).email
    .subject;
  const scripted = script[subject] ?? {};
  return Object.fromEntries(
    Object.keys(request.questions).map((key) => [
      key,
      scripted[key] ?? (key === "from_person" ? 0.9 : 0),
    ])
  );
});

const NoSendAs = Layer.succeed(
  SendAs,
  SendAs.of({
    aliases: () => Effect.fail(new ProviderUnavailable({ provider: "none" })),
  })
);

export const ClassifyHarness = Layer.mergeAll(ClassifierLive, InboxLive).pipe(
  Layer.provideMerge(DraftTriggerLive),
  Layer.provideMerge(
    Layer.mergeAll(
      BillingOff,
      AiStoreLive,
      AmbientLabelsLive,
      ContactProjectionLive,
      DraftStoreLive,
      ComposeStoreLive,
      NoSendAs,
      MailStoreLive,
      TestAiQueue,
      jev.layer
    )
  ),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

export const classify = (accountId: MailAccountId, messageId: string) =>
  Effect.flatMap(Classifier, (classifier) =>
    classifier.classify({
      _tag: "Classify",
      accountId,
      messageId: messageId as never,
    })
  );
