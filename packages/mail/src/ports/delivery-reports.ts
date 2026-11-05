import type { Transient } from "@avazal/schema/provider-errors";
import { Context, Effect, Layer } from "effect";
import type { MailAccountId } from "../domain/account";
import type { MailMessageId } from "../domain/events";
import type { DeliveryReportEntry } from "./mail-provider";

export interface ReceivedDeliveryReport {
  readonly entries: readonly DeliveryReportEntry[];
  readonly inReplyTo: string | undefined;
  readonly receivedAt: Date;
  readonly reportMessageId: MailMessageId;
}

export interface ReportingAccount {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
}

export interface DeliveryReportsShape {
  readonly record: (
    account: ReportingAccount,
    reports: readonly ReceivedDeliveryReport[]
  ) => Effect.Effect<void, Transient>;
}

export class DeliveryReports extends Context.Tag(
  "@avazal/mail/DeliveryReports"
)<DeliveryReports, DeliveryReportsShape>() {}

export const DeliveryReportsNoop = Layer.succeed(
  DeliveryReports,
  DeliveryReports.of({ record: () => Effect.void })
);
