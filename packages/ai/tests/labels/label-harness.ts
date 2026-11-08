import { BillingOff } from "@avazal/billing/ports/billing";
import { ContactProjectionLive } from "@avazal/contacts/services/contact-projection";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { smartLabelAssignment } from "@avazal/db/schema";
import { ProviderUnavailable } from "@avazal/mail/domain/errors";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { TestDatabase } from "@avazal/testing/test-database";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { AiStoreLive } from "../../src/repositories/ai-store";
import { ComposeStoreLive } from "../../src/repositories/compose/compose-store";
import { DraftStoreLive } from "../../src/repositories/drafts/draft-store";
import { LabelStoreLive } from "../../src/repositories/labels/label-store";
import {
  Classifier,
  ClassifierLive,
} from "../../src/services/classification/classify";
import { SmartLabelsLive } from "../../src/services/classification/smart-labels";
import { DraftTriggerLive } from "../../src/services/drafts/draft-trigger";
import { InboxLive } from "../../src/services/inbox";
import { makeJevMemory } from "../../src/services/jev/jev-memory";
import { TestAiQueue } from "../../src/services/queue/test-ai-queue";

type Script = Readonly<Record<string, Readonly<Record<string, number>>>>;

let script: Script = {};

export const scriptJev = (next: Script) => {
  script = next;
};

const labelName = /"([^"]+)" label\?/;

const questionName = (key: string, question: unknown) => {
  const asked = (question as { instructions?: { question?: string } })
    .instructions?.question;
  return key.startsWith("slbl_") ? (asked?.match(labelName)?.[1] ?? key) : key;
};

export const jev = makeJevMemory((request) => {
  const subject = (request.state as { email: { subject: string } }).email
    .subject;
  const scripted = script[subject] ?? {};
  return Object.fromEntries(
    Object.entries(request.questions).map(([key, question]) => {
      const name = questionName(key, question);
      const fallback = key === "from_person" ? 0.9 : 0;
      return [key, scripted[name] ?? fallback];
    })
  );
});

export const askedNames = () =>
  jev
    .calls()
    .map((call) =>
      Object.entries(call.questions).map(([key, question]) =>
        questionName(key, question)
      )
    );

const NoSendAs = Layer.succeed(
  SendAs,
  SendAs.of({
    aliases: () => Effect.fail(new ProviderUnavailable({ provider: "none" })),
  })
);

export const LabelHarness = Layer.mergeAll(
  SmartLabelsLive,
  ClassifierLive,
  InboxLive
).pipe(
  Layer.provideMerge(DraftTriggerLive),
  Layer.provideMerge(
    Layer.mergeAll(
      BillingOff,
      AiStoreLive,
      ContactProjectionLive,
      LabelStoreLive,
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

export const classify = (
  accountId: MailAccountId,
  messageId: string,
  labelsOnly?: boolean
) =>
  Effect.flatMap(Classifier, (classifier) =>
    classifier.classify({
      _tag: "Classify",
      accountId,
      messageId: messageId as never,
      ...(labelsOnly === undefined ? {} : { labelsOnly }),
    })
  );

export const assignmentsOf = (messageId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          labelId: smartLabelAssignment.labelId,
          probability: smartLabelAssignment.probability,
        })
        .from(smartLabelAssignment)
        .where(eq(smartLabelAssignment.messageId, messageId))
        .orderBy(asc(smartLabelAssignment.labelId))
    )
  );
