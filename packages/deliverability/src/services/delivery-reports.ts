import {
  DeliveryReports,
  type ReceivedDeliveryReport,
  type ReportingAccount,
} from "@avazal/mail/ports/delivery-reports";
import type { DeliveryReportEntry } from "@avazal/mail/ports/mail-provider";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { OutboxRepository } from "@avazal/mail/repositories/outbox/outbox";
import { Effect, Layer, Option } from "effect";
import { classify } from "../domain/bounce";
import type {
  DeliveryFailure,
  RecipientSuppression,
} from "../domain/dns/records";
import { domainOf } from "../domain/health/domain-checks";
import { DeliveryFailures } from "../repositories/delivery-failures";
import { RecipientSuppressions } from "../repositories/recipient-suppressions";

const FAILED_ACTIONS = new Set(["failed", "delayed"]);

export const DeliveryReportsLive = Layer.effect(
  DeliveryReports,
  Effect.gen(function* () {
    const failures = yield* DeliveryFailures;
    const suppressions = yield* RecipientSuppressions;
    const outbox = yield* OutboxRepository;
    const store = yield* MailStore;

    const link = (account: ReportingAccount, original: string | undefined) =>
      Effect.gen(function* () {
        if (original === undefined) {
          return { outboxId: null, sentMessageId: null };
        }
        const entry = yield* outbox.byMessageId(original);
        const sent = yield* store.messageByRfc822Id(
          account.accountId,
          original
        );
        return {
          outboxId: Option.match(entry, {
            onNone: () => null,
            onSome: (found) =>
              found.accountId === account.accountId ? found.id : null,
          }),
          sentMessageId: Option.getOrNull(sent),
        };
      });

    const failureOf = (
      account: ReportingAccount,
      report: ReceivedDeliveryReport,
      entry: DeliveryReportEntry
    ) =>
      Effect.gen(function* () {
        const classified = classify(entry.status, entry.diagnosticCode);
        const linked = yield* link(
          account,
          entry.originalMessageId ?? report.inReplyTo
        );
        return {
          reportMessageId: report.reportMessageId,
          recipient: entry.finalRecipient,
          accountId: account.accountId,
          organizationId: account.organizationId,
          ...linked,
          statusCode: classified.code,
          class:
            entry.action === "delayed" && classified.class === "hard"
              ? "soft"
              : classified.class,
          receiver: domainOf(entry.finalRecipient),
          diagnostic: entry.diagnosticCode ?? null,
          reportedAt: report.receivedAt,
        } satisfies DeliveryFailure;
      });

    const suppressionOf = (failure: DeliveryFailure): RecipientSuppression => ({
      accountId: failure.accountId,
      address: failure.recipient,
      organizationId: failure.organizationId,
      reason: "hard_bounce",
      sourceReportMessageId: failure.reportMessageId,
      expiresAt: null,
      createdAt: failure.reportedAt,
    });

    const record = Effect.fn("DeliveryReports.record")(
      function* (
        account: ReportingAccount,
        reports: readonly ReceivedDeliveryReport[]
      ) {
        const rows = yield* Effect.forEach(reports, (report) =>
          Effect.forEach(
            report.entries.filter((entry) => FAILED_ACTIONS.has(entry.action)),
            (entry) => failureOf(account, report, entry)
          )
        );
        const recorded = yield* failures.record(rows.flat());
        yield* suppressions.suppress(
          recorded
            .filter((failure) => failure.class === "hard")
            .map(suppressionOf)
        );
        if (recorded.length > 0) {
          yield* Effect.logInfo("delivery failures recorded").pipe(
            Effect.annotateLogs({ failures: recorded.length })
          );
        }
      },
      (effect, account) =>
        Effect.annotateLogs(effect, {
          accountId: account.accountId,
          organizationId: account.organizationId,
        })
    );

    return DeliveryReports.of({ record });
  })
);
