import {
  MailAccounts,
  type SendingMailbox,
} from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import type { SendingDomain } from "../../domain/dns/records";
import { SendingDomainNotFound } from "../../domain/errors";
import {
  DELIVERY_WINDOW,
  type DeliveryHistory,
} from "../../domain/health/delivery-health";
import { domainChecks, domainOf } from "../../domain/health/domain-checks";
import {
  type Pacing,
  postmasterView,
  toHealth,
} from "../../domain/health/domain-health";
import { rampProgress } from "../../domain/ramp";
import { DnsResolver } from "../../ports/dns-resolver";
import { DeliveryFailures } from "../../repositories/delivery-failures";
import { RecipientSuppressions } from "../../repositories/recipient-suppressions";
import { SendingDomains } from "../../repositories/sending-domains";
import { gatherAnswers } from "../dns/dns-answers";
import { RampHistories } from "./ramp-histories";

const DEFAULT_TIME_ZONE = "UTC";

export interface SendingHealthShape {
  readonly check: (
    organizationId: string,
    domain: string,
    timeZone?: string
  ) => Effect.Effect<DomainHealth>;
  readonly checkAll: (accountId?: MailAccountId) => Effect.Effect<number>;
  readonly current: (
    session: Session,
    domain: string,
    timeZone?: string
  ) => Effect.Effect<DomainHealth, SendingDomainNotFound>;
  readonly domain: (
    session: Session,
    domain: string,
    timeZone?: string
  ) => Effect.Effect<DomainHealth, SendingDomainNotFound>;
  readonly overview: (
    session: Session,
    timeZone?: string
  ) => Effect.Effect<readonly DomainHealth[]>;
  readonly setWarmUp: (
    session: Session,
    domain: string,
    warmUp: boolean,
    timeZone?: string
  ) => Effect.Effect<DomainHealth, SendingDomainNotFound>;
}

export class SendingHealth extends Context.Tag(
  "@avazal/deliverability/SendingHealth"
)<SendingHealth, SendingHealthShape>() {}

const recipientsOf = (sent: { readonly to: string; readonly cc: string }) =>
  parseAddressList(sent.to).length + parseAddressList(sent.cc).length;

const domainsOf = (mailboxes: readonly SendingMailbox[]) => [
  ...new Set(mailboxes.map((mailbox) => domainOf(mailbox.email))),
];

export const SendingHealthLive = Layer.effect(
  SendingHealth,
  Effect.gen(function* () {
    const resolver = yield* DnsResolver;
    const domains = yield* SendingDomains;
    const mailboxes = yield* MailAccounts;
    const store = yield* MailStore;
    const failures = yield* DeliveryFailures;
    const ramps = yield* RampHistories;
    const suppressions = yield* RecipientSuppressions;

    const historyOf = (accountIds: readonly MailAccountId[]) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const since = new Date(
          now.getTime() - Duration.toMillis(DELIVERY_WINDOW)
        );
        const sent = yield* Effect.forEach(accountIds, (accountId) =>
          store.sentAddressesSince(accountId, since)
        );
        const failed = yield* Effect.forEach(accountIds, (accountId) =>
          failures.since(accountId, since)
        );
        return {
          now,
          sentRecipients: sent
            .flat()
            .reduce((total, entry) => total + recipientsOf(entry), 0),
          failures: failed.flat(),
        } satisfies DeliveryHistory;
      });

    const pacingOf = (
      sending: SendingDomain,
      on: readonly SendingMailbox[],
      timeZone: string
    ) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const progress = yield* Effect.forEach(
          sending.warmUp ? on : [],
          (mailbox) =>
            Effect.map(
              ramps.history(
                {
                  accountId: mailbox.id,
                  organizationId: sending.organizationId,
                  senderEmail: mailbox.email,
                  timeZone,
                },
                now
              ),
              (history) => rampProgress(history, now, mailbox.email)
            )
        );
        const emails = new Map(
          on.map((mailbox) => [mailbox.id, mailbox.email])
        );
        const active = yield* suppressions.activeFor(
          on.map((mailbox) => mailbox.id),
          now
        );
        return {
          ramps: progress.filter((ramp) => ramp !== undefined),
          suppressed: active.flatMap((suppression) => {
            const mailbox = emails.get(suppression.accountId);
            return mailbox === undefined
              ? []
              : [
                  {
                    address: suppression.address,
                    mailbox,
                    suppressedAt: suppression.createdAt,
                  },
                ];
          }),
        } satisfies Pacing;
      });

    const healthOf = (
      sending: SendingDomain,
      timeZone = DEFAULT_TIME_ZONE,
      viewer?: string
    ) =>
      Effect.gen(function* () {
        const on = yield* mailboxesOn(sending.organizationId, sending.domain);
        return toHealth(
          sending,
          yield* historyOf(on.map((mailbox) => mailbox.id)),
          yield* pacingOf(sending, on, timeZone),
          postmasterView(sending, on, viewer)
        );
      });

    const mailboxesOn = (organizationId: string, domain: string) =>
      mailboxes
        .sendingMailboxes({ organizationId })
        .pipe(
          Effect.map((all) =>
            all.filter((mailbox) => domainOf(mailbox.email) === domain)
          )
        );

    const accountsOn = (organizationId: string, domain: string) =>
      Effect.map(mailboxesOn(organizationId, domain), (on) =>
        on.map((mailbox) => mailbox.id)
      );

    const check = Effect.fn("SendingHealth.check")(
      function* (
        organizationId: string,
        domain: string,
        timeZone?: string,
        viewer?: string
      ) {
        const answers = yield* gatherAnswers(domain).pipe(
          Effect.provideService(DnsResolver, resolver)
        );
        const checkedAt = new Date(yield* Clock.currentTimeMillis);
        const checks = domainChecks(domain, answers);
        const saved = yield* domains.save(
          { organizationId, domain, checks, checkedAt },
          yield* accountsOn(organizationId, domain)
        );
        if (Option.isSome(saved.changed)) {
          yield* Effect.logInfo("sending health changed").pipe(
            Effect.annotateLogs({ state: saved.changed.value })
          );
        }
        return yield* healthOf(saved.domain, timeZone, viewer);
      },
      (effect, organizationId, domain) =>
        Effect.annotateLogs(effect, { organizationId, domain })
    );

    const ownedDomains = (session: Session) =>
      Effect.map(mailboxes.sendingMailboxes(session), domainsOf);

    const stored = (session: Session, domain: string, timeZone?: string) =>
      domains.get(session.organizationId, domain).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              check(session.organizationId, domain, timeZone, session.userId),
            onSome: (sending) => healthOf(sending, timeZone, session.userId),
          })
        )
      );

    const owned = (session: Session, domain: string) =>
      Effect.gen(function* () {
        const wanted = domain.trim().toLowerCase();
        const all = yield* ownedDomains(session);
        if (!all.includes(wanted)) {
          return yield* new SendingDomainNotFound({ domain: wanted });
        }
        return wanted;
      });

    const overview = Effect.fn("SendingHealth.overview")(
      function* (session: Session, timeZone?: string) {
        const owned = yield* ownedDomains(session);
        return yield* Effect.forEach(owned, (domain) =>
          stored(session, domain, timeZone)
        );
      },
      (effect, session) =>
        Effect.annotateLogs(effect, { organizationId: session.organizationId })
    );

    const domain = Effect.fn("SendingHealth.domain")(
      function* (session: Session, domain: string, timeZone?: string) {
        const wanted = yield* owned(session, domain);
        return yield* check(
          session.organizationId,
          wanted,
          timeZone,
          session.userId
        );
      },
      (effect, session) =>
        Effect.annotateLogs(effect, { organizationId: session.organizationId })
    );

    const checkAll = Effect.fn("SendingHealth.checkAll")(function* (
      accountId?: MailAccountId
    ) {
      const all = yield* mailboxes.sendingMailboxes();
      const targets = new Map(
        all
          .filter(
            (mailbox) => accountId === undefined || mailbox.id === accountId
          )
          .map((mailbox) => {
            const domain = domainOf(mailbox.email);
            return [
              `${mailbox.organizationId}:${domain}`,
              { organizationId: mailbox.organizationId, domain },
            ] as const;
          })
      );
      yield* Effect.forEach(
        targets.values(),
        (target) =>
          check(target.organizationId, target.domain).pipe(
            Effect.catchAllCause((cause) =>
              Effect.logWarning("sending domain check failed", cause)
            )
          ),
        { concurrency: 4, discard: true }
      );
      return targets.size;
    });

    const current = Effect.fn("SendingHealth.current")(
      function* (session: Session, domain: string, timeZone?: string) {
        return yield* stored(session, yield* owned(session, domain), timeZone);
      },
      (effect, session, domain) =>
        Effect.annotateLogs(effect, {
          organizationId: session.organizationId,
          domain,
        })
    );

    const setWarmUp = Effect.fn("SendingHealth.setWarmUp")(
      function* (
        session: Session,
        domain: string,
        warmUp: boolean,
        timeZone?: string
      ) {
        const wanted = yield* owned(session, domain);
        yield* stored(session, wanted, timeZone);
        const saved = yield* domains.setWarmUp(
          session.organizationId,
          wanted,
          warmUp
        );
        return yield* Option.match(saved, {
          onNone: () => new SendingDomainNotFound({ domain: wanted }),
          onSome: (sending) => healthOf(sending, timeZone, session.userId),
        });
      },
      (effect, session, domain, warmUp) =>
        Effect.annotateLogs(effect, {
          organizationId: session.organizationId,
          domain,
          warmUp,
        })
    );

    return SendingHealth.of({
      setWarmUp,
      check: (organizationId, domain, timeZone) =>
        check(organizationId, domain, timeZone),
      checkAll,
      current,
      domain,
      overview,
    });
  })
);
