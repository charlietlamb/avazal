import { MailStore } from "@avazal/mail/repositories/mail-store";
import { OutboxRepository } from "@avazal/mail/repositories/outbox/outbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { Context, Duration, Effect, Layer, Option } from "effect";
import { domainOf } from "../../domain/health/domain-checks";
import type { RampHistory } from "../../domain/ramp";
import { DeliveryFailures } from "../../repositories/delivery-failures";
import { SendingDomains } from "../../repositories/sending-domains";
import { RampConfig } from "./ramp-config";

const LOOKBACK = Duration.days(8);
const INCIDENT_WINDOW = Duration.days(7);
const NEW_CONTACT_CONCURRENCY = 4;

export interface RampSubject {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
  readonly senderEmail: string;
  readonly timeZone: string;
}

export interface RampHistoriesShape {
  readonly history: (
    subject: RampSubject,
    now: Date
  ) => Effect.Effect<RampHistory>;
  readonly isNewContact: (
    accountId: MailAccountId,
    recipients: readonly string[],
    now: Date
  ) => Effect.Effect<boolean>;
}

export class RampHistories extends Context.Tag(
  "@avazal/deliverability/RampHistories"
)<RampHistories, RampHistoriesShape>() {}

const earliest = (dates: readonly Date[], fallback: Date) =>
  dates.reduce(
    (first, date) => (date.getTime() < first.getTime() ? date : first),
    fallback
  );

export const RampHistoriesLive = Layer.effect(
  RampHistories,
  Effect.gen(function* () {
    const settings = yield* RampConfig;
    const outbox = yield* OutboxRepository;
    const store = yield* MailStore;
    const failures = yield* DeliveryFailures;
    const domains = yield* SendingDomains;

    const isNewContact = (
      accountId: MailAccountId,
      recipients: readonly string[],
      before: Date
    ) =>
      Effect.map(store.knownAddresses(accountId, recipients, before), (known) =>
        recipients.some((address) => !known.has(address))
      );

    const history = Effect.fn("RampHistories.history")(
      function* (subject: RampSubject, now: Date) {
        const since = (window: Duration.Duration) =>
          new Date(now.getTime() - Duration.toMillis(window));
        const firstSend = yield* outbox.firstCreatedAt(subject.accountId);
        const firstCheck = yield* domains.get(
          subject.organizationId,
          domainOf(subject.senderEmail)
        );
        const entries = yield* outbox.liveSince(
          subject.accountId,
          since(LOOKBACK)
        );
        const fresh = yield* Effect.filter(
          entries.filter((entry) => entry.message.threading === undefined),
          (entry) =>
            isNewContact(
              subject.accountId,
              [
                ...entry.message.to,
                ...entry.message.cc,
                ...entry.message.bcc,
              ].map((recipient) => recipient.email),
              entry.createdAt
            ),
          { concurrency: NEW_CONTACT_CONCURRENCY }
        );
        const incidents = (yield* failures.since(
          subject.accountId,
          since(INCIDENT_WINDOW)
        )).filter((failure) => failure.class !== "soft");
        return {
          settings,
          timeZone: subject.timeZone,
          rampStart: earliest(
            [
              ...Option.toArray(firstSend),
              ...Option.toArray(
                Option.map(firstCheck, (domain) => domain.firstCheckedAt)
              ),
            ],
            now
          ),
          newContactSends: fresh.map((entry) => entry.sendAt),
          lastIncidentAt: incidents.at(-1)?.reportedAt,
        } satisfies RampHistory;
      },
      (effect, subject) =>
        Effect.annotateLogs(effect, { accountId: subject.accountId })
    );

    return RampHistories.of({ history, isNewContact });
  })
);
