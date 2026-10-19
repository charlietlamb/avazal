import type { MailAccountId } from "@avazal/mail/account";
import { MailAccounts, type SendingMailbox } from "@avazal/mail/mail-accounts";
import type { DomainHealth } from "@avazal/schema/deliverability";
import type { Session } from "@avazal/schema/mail";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { type DnsAnswer, type DnsAnswers, lookupKey } from "../domain/dns";
import {
  domainChecks,
  domainOf,
  pendingLookups,
} from "../domain/domain-checks";
import { SendingDomainNotFound } from "../domain/errors";
import { summarise } from "../domain/health";
import type { SendingDomain } from "../domain/records";
import { DnsResolver } from "../ports/dns-resolver";
import { SendingDomains } from "../repositories/sending-domains";

const MAX_LOOKUP_ROUNDS = 12;
const LOOKUP_CONCURRENCY = 8;

export interface SendingHealthShape {
  readonly check: (
    organizationId: string,
    domain: string
  ) => Effect.Effect<DomainHealth>;
  readonly checkAll: (accountId?: MailAccountId) => Effect.Effect<number>;
  readonly domain: (
    session: Session,
    domain: string
  ) => Effect.Effect<DomainHealth, SendingDomainNotFound>;
  readonly overview: (
    session: Session
  ) => Effect.Effect<readonly DomainHealth[]>;
}

export class SendingHealth extends Context.Tag(
  "@avazal/deliverability/SendingHealth"
)<SendingHealth, SendingHealthShape>() {}

const toHealth = (sending: SendingDomain): DomainHealth => ({
  domain: sending.domain,
  state: summarise(sending.checks).state,
  items: sending.checks,
  checkedAt: sending.checkedAt,
});

const domainsOf = (mailboxes: readonly SendingMailbox[]) => [
  ...new Set(mailboxes.map((mailbox) => domainOf(mailbox.email))),
];

export const SendingHealthLive = Layer.effect(
  SendingHealth,
  Effect.gen(function* () {
    const resolver = yield* DnsResolver;
    const domains = yield* SendingDomains;
    const mailboxes = yield* MailAccounts;

    const gather = Effect.fn("SendingHealth.gather")(function* (
      domain: string
    ) {
      const answers = new Map<string, DnsAnswer>();
      for (let round = 0; round < MAX_LOOKUP_ROUNDS; round += 1) {
        const pending = pendingLookups(domain, answers);
        if (pending.length === 0) {
          break;
        }
        const results = yield* Effect.forEach(
          pending,
          (lookup) =>
            resolver.resolve(lookup.type, lookup.host).pipe(
              Effect.either,
              Effect.map((answer) => [lookupKey(lookup), answer] as const)
            ),
          { concurrency: LOOKUP_CONCURRENCY }
        );
        for (const [key, answer] of results) {
          answers.set(key, answer);
        }
      }
      return answers satisfies DnsAnswers;
    });

    const accountsOn = (organizationId: string, domain: string) =>
      mailboxes
        .sendingMailboxes()
        .pipe(
          Effect.map((all) =>
            all
              .filter(
                (mailbox) =>
                  mailbox.organizationId === organizationId &&
                  domainOf(mailbox.email) === domain
              )
              .map((mailbox) => mailbox.id)
          )
        );

    const check = Effect.fn("SendingHealth.check")(
      function* (organizationId: string, domain: string) {
        const answers = yield* gather(domain);
        const checkedAt = new Date(yield* Clock.currentTimeMillis);
        const checks = domainChecks(domain, answers);
        const state = summarise(checks).state;
        const previous = yield* domains.get(organizationId, domain);
        const changed = Option.match(previous, {
          onNone: () => false,
          onSome: (stored) => summarise(stored.checks).state !== state,
        });
        const saved = yield* domains.save(
          { organizationId, domain, checks, checkedAt },
          changed
            ? { state, accounts: yield* accountsOn(organizationId, domain) }
            : undefined
        );
        if (changed) {
          yield* Effect.logInfo("sending health changed").pipe(
            Effect.annotateLogs({ state })
          );
        }
        return toHealth(saved);
      },
      (effect, organizationId, domain) =>
        Effect.annotateLogs(effect, { organizationId, domain })
    );

    const ownedDomains = (session: Session) =>
      Effect.map(mailboxes.sendingMailboxes(session), domainsOf);

    const stored = (organizationId: string, domain: string) =>
      domains.get(organizationId, domain).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => check(organizationId, domain),
            onSome: (sending) => Effect.succeed(toHealth(sending)),
          })
        )
      );

    const overview = Effect.fn("SendingHealth.overview")(
      function* (session: Session) {
        const owned = yield* ownedDomains(session);
        return yield* Effect.forEach(owned, (domain) =>
          stored(session.organizationId, domain)
        );
      },
      (effect, session) =>
        Effect.annotateLogs(effect, { organizationId: session.organizationId })
    );

    const domain = Effect.fn("SendingHealth.domain")(
      function* (session: Session, domain: string) {
        const wanted = domain.trim().toLowerCase();
        const owned = yield* ownedDomains(session);
        if (!owned.includes(wanted)) {
          return yield* new SendingDomainNotFound({ domain: wanted });
        }
        return yield* check(session.organizationId, wanted);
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

    return SendingHealth.of({ check, checkAll, domain, overview });
  })
);
