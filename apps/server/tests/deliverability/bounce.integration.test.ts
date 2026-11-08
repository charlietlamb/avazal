import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  mailDeliveryFailure,
  mailMessage,
  mailOutbox,
  mailRecipientSuppression,
} from "@avazal/db/schema";
import { DeliveryFailures } from "@avazal/deliverability/repositories/delivery-failures";
import { RecipientSuppressions } from "@avazal/deliverability/repositories/recipient-suppressions";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { holdsText } from "../security/sealed-mail";
import { accountState, connectWithSession } from "../worker/worker-harness";

const GONE = "gone@northwind.example";
const DIAGNOSTIC =
  "550-5.1.1 The email account that you tried to reach does not exist. - gsmtp";
const THREE_DAYS = "3 days";

it.live(ApiHarness, 90_000)("bounce intelligence", (it) => {
  it.effect(
    "a bounce from Gmail records the failure and suppression, keeps the thread in Waiting and shows Not delivered",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* GmailFake;
        const jobs = yield* MailJobs;
        const { accountId, session } = yield* connectWithSession("bouncer");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* fake.bounce(GONE, { status: "5.1.1", diagnostic: DIAGNOSTIC });
        const call = yield* apiClient(session);

        const created = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: [`Priya <${GONE}>`],
            cc: [],
            bcc: [],
            subject: "Catching up",
            body: "Are you free next week?",
          }),
        });
        yield* call(`/v1/mail/compose/${created.body.id}/send`, {
          method: "POST",
          body: "{}",
        });
        const [outbox] = yield* eventually(
          Effect.promise(() =>
            db
              .select()
              .from(mailOutbox)
              .where(eq(mailOutbox.accountId, accountId))
          ),
          (rows) => rows[0]?.status === "sent"
        );
        yield* jobs.enqueue({ _tag: "Sync", accountId });

        const failures = yield* eventually(
          (yield* DeliveryFailures).since(accountId, new Date(0)),
          (rows) => rows.length > 0
        );
        const storedFailures = yield* Effect.promise(() =>
          db
            .select()
            .from(mailDeliveryFailure)
            .where(eq(mailDeliveryFailure.accountId, accountId))
        );
        const [sent] = yield* Effect.promise(() =>
          db
            .select()
            .from(mailMessage)
            .where(
              sql`${mailMessage.accountId} = ${accountId} AND 'SENT' = ANY(${mailMessage.providerLabels})`
            )
        );
        const [report] = yield* Effect.promise(() =>
          db
            .select()
            .from(mailMessage)
            .where(
              sql`${mailMessage.accountId} = ${accountId} AND ${mailMessage.deliveryReport}`
            )
        );
        const suppressions = yield* (yield* RecipientSuppressions).activeFor(
          [accountId],
          new Date()
        );
        const storedSuppressions = yield* Effect.promise(() =>
          db
            .select()
            .from(mailRecipientSuppression)
            .where(eq(mailRecipientSuppression.accountId, accountId))
        );

        expect(failures).toEqual([
          {
            reportMessageId: report?.id ?? "",
            recipient: GONE,
            accountId,
            organizationId: outbox?.organizationId,
            outboxId: outbox
              ? Schema.decodeUnknownSync(OutboxId)(outbox.id)
              : null,
            sentMessageId: sent?.id ?? null,
            statusCode: "5.1.1",
            class: "hard",
            receiver: "northwind.example",
            diagnostic: DIAGNOSTIC,
            reportedAt: report?.internalDate ?? new Date(0),
          },
        ]);
        expect(
          storedFailures.map((row) => [
            holdsText(row.recipient, GONE),
            holdsText(row.diagnostic, "does not exist"),
          ])
        ).toEqual([[false, false]]);
        expect(report?.threadId).toBe(sent?.threadId ?? "");
        expect(suppressions).toEqual([
          {
            accountId,
            address: GONE,
            organizationId: outbox?.organizationId,
            reason: "hard_bounce",
            sourceReportMessageId: report?.id ?? null,
            expiresAt: null,
            createdAt: report?.internalDate ?? new Date(0),
          },
        ]);

        expect(
          storedSuppressions.map((row) => [
            holdsText(row.address, GONE),
            holdsText(row.reason, "hard_bounce"),
          ])
        ).toEqual([[false, false]]);

        yield* Effect.promise(() =>
          db.execute(
            sql`UPDATE mail_messages SET internal_date = internal_date - ${THREE_DAYS}::interval WHERE thread_id = ${sent?.threadId ?? ""}`
          )
        );
        const waiting = yield* call("/v1/mail/threads?tab=waiting");
        const updates = yield* call("/v1/mail/threads?tab=updates");
        const detail = yield* call(`/v1/mail/threads/${sent?.threadId}`);
        const sentMessage = detail.body.messages.find(
          (message: { id: string }) => message.id === sent?.id
        );

        expect(
          waiting.body.threads.map((thread: { id: string }) => thread.id)
        ).toEqual([sent?.threadId]);
        expect(
          updates.body.threads.map((thread: { id: string }) => thread.id)
        ).toEqual([]);
        expect(sentMessage.deliveryFailures).toEqual([
          {
            recipient: GONE,
            statusCode: "5.1.1",
            class: "hard",
            receiver: "northwind.example",
            summary: "The address doesn't exist",
            reportedAt: report?.internalDate.toISOString(),
          },
        ]);
      }).pipe(Effect.scoped)
  );
});
