import { makeSecretBox, SecretBox } from "@avazal/auth/secret-box";
import { BillingOff } from "@avazal/billing/billing";
import { ContactProjectionLive } from "@avazal/contacts/contact-projection";
import { Database } from "@avazal/db/client";
import { smartLabelAssignment } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { ProviderUnavailable } from "@avazal/mail/errors";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { SendAs } from "@avazal/mail/send-as";
import { TestDatabase } from "@avazal/testing/test-database";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer, Redacted } from "effect";
import { AiStoreLive } from "../src/repositories/ai-store";
import { ComposeStoreLive } from "../src/repositories/compose-store";
import { DraftStoreLive } from "../src/repositories/draft-store";
import { LabelStoreLive } from "../src/repositories/label-store";
import { Classifier, ClassifierLive } from "../src/services/classify";
import { DraftTriggerLive } from "../src/services/draft-trigger";
import { InboxLive } from "../src/services/inbox";
import { makeJevMemory } from "../src/services/jev-memory";
import { SmartLabelsLive } from "../src/services/smart-labels";
import { TestAiQueue } from "../src/services/test-ai-queue";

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
  Layer.provideMerge(
    Layer.succeed(
      SecretBox,
      makeSecretBox(Redacted.make("test-secret-at-least-32-characters-long"))
    )
  ),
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
