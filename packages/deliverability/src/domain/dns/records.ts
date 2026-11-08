import { MailAccountId } from "@avazal/schema/mail/events";
import {
  FailureClass,
  HealthItem,
} from "@avazal/schema/mail/sending/deliverability";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { Schema } from "effect";
import { PostmasterRecord } from "../postmaster";

export const DeliveryFailure = Schema.Struct({
  reportMessageId: Schema.String,
  recipient: Schema.String,
  accountId: MailAccountId,
  organizationId: Schema.String,
  outboxId: Schema.NullOr(OutboxId),
  sentMessageId: Schema.NullOr(Schema.String),
  statusCode: Schema.String,
  class: FailureClass,
  receiver: Schema.String,
  diagnostic: Schema.NullOr(Schema.String),
  reportedAt: Schema.DateFromSelf,
});
export type DeliveryFailure = typeof DeliveryFailure.Type;

export const SuppressionReason = Schema.Literal("hard_bounce");
export type SuppressionReason = typeof SuppressionReason.Type;

export const RecipientSuppression = Schema.Struct({
  accountId: MailAccountId,
  address: Schema.String,
  organizationId: Schema.String,
  reason: SuppressionReason,
  sourceReportMessageId: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.DateFromSelf),
  createdAt: Schema.DateFromSelf,
});
export type RecipientSuppression = typeof RecipientSuppression.Type;

export const DomainChecks = Schema.Array(HealthItem);
export type DomainChecks = typeof DomainChecks.Type;

export const SendingDomain = Schema.Struct({
  organizationId: Schema.String,
  domain: Schema.String,
  checks: DomainChecks,
  checkedAt: Schema.DateFromSelf,
  firstCheckedAt: Schema.DateFromSelf,
  postmaster: Schema.NullOr(PostmasterRecord),
  warmUp: Schema.Boolean,
});
export type SendingDomain = typeof SendingDomain.Type;
