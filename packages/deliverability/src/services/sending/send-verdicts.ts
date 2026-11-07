import type { OutgoingEmail } from "@avazal/mail/domain/mime/outgoing";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type {
  SendVerdict,
  SendWarning,
} from "@avazal/schema/mail/sending/deliverability";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import type { DomainChecks } from "../../domain/dns/records";
import { DELIVERY_WINDOW } from "../../domain/health/delivery-health";
import { domainOf, isManagedByGoogle } from "../../domain/health/domain-checks";
import { rampPace } from "../../domain/ramp";
import {
  draftLinks,
  type VerdictContext,
  type VerdictDraft,
  verdict,
} from "../../domain/verdict";
import { DnsResolver } from "../../ports/dns-resolver";
import { WebRisk } from "../../ports/web-risk";
import { DeliveryFailures } from "../../repositories/delivery-failures";
import { RecipientSuppressions } from "../../repositories/recipient-suppressions";
import { SendingDomains } from "../../repositories/sending-domains";
import { RampHistories } from "./ramp-histories";

const LAST_DAY = Duration.days(1);
const DEFAULT_TIME_ZONE = "UTC";
const ENFORCING_DMARC = /\bp=(quarantine|reject)\b/i;
const DOMAIN_CONCURRENCY = 8;

export interface SendVerdictsShape {
  readonly review: (
    session: Session,
    accountId: MailAccountId,
    draft: VerdictDraft,
    timeZone: string | undefined
  ) => Effect.Effect<SendVerdict>;
}

export class SendVerdicts extends Context.Tag(
  "@avazal/deliverability/SendVerdicts"
)<SendVerdicts, SendVerdictsShape>() {}

export const draftOfEmail = (email: OutgoingEmail): VerdictDraft => ({
  recipients: [...email.to, ...email.cc, ...email.bcc].map(
    (recipient) => recipient.email
  ),
  senderEmail: email.from.email,
  subject: email.subject,
  takenSlots: [],
  text: email.body.text,
  html: email.body.html,
  isReply: email.threading !== undefined,
  attachmentNames: [],
});

const stateOf = (checks: DomainChecks, id: "spf" | "dkim" | "dmarc") =>
  checks.find((item) => item.id === id);

const authFailing = (checks: DomainChecks) =>
  stateOf(checks, "spf")?.state === "action" &&
  stateOf(checks, "dkim")?.state === "action" &&
  ENFORCING_DMARC.test(stateOf(checks, "dmarc")?.evidence ?? "");

export const SendVerdictsLive = Layer.effect(
  SendVerdicts,
  Effect.gen(function* () {
    const resolver = yield* DnsResolver;
    const webRisk = yield* WebRisk;
    const suppressions = yield* RecipientSuppressions;
    const failures = yield* DeliveryFailures;
    const domains = yield* SendingDomains;
    const store = yield* MailStore;
    const ramps = yield* RampHistories;

    const paceWarning = (
      session: Session,
      accountId: MailAccountId,
      draft: VerdictDraft,
      timeZone: string,
      now: Date
    ) =>
      Effect.gen(function* () {
        if (draft.isReply) {
          return;
        }
        const sending = yield* domains.get(
          session.organizationId,
          domainOf(draft.senderEmail)
        );
        if (!Option.exists(sending, (domain) => domain.warmUp)) {
          return;
        }
        if (!(yield* ramps.isNewContact(accountId, draft.recipients, now))) {
          return;
        }
        const history = yield* ramps.history(
          {
            accountId,
            organizationId: session.organizationId,
            senderEmail: draft.senderEmail,
            timeZone,
          },
          now
        );
        const pace = rampPace(history, now);
        if (pace === undefined) {
          return;
        }
        return {
          id: "warm_up_pace",
          message: `You've written to ${pace.usedToday} new people today, past this week's warm-up pace of ${pace.budgetToday}. It still sends now.`,
        } satisfies SendWarning;
      });

    const receives = (domain: string) =>
      Effect.gen(function* () {
        const mx = yield* resolver.resolve("mx", domain);
        if (mx.length > 0) {
          return true;
        }
        return (yield* resolver.resolve("a", domain)).length > 0;
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logDebug("recipient domain lookup failed").pipe(
            Effect.annotateLogs({ domain, reason: error.reason }),
            Effect.as(true)
          )
        )
      );

    const unreachable = (draft: VerdictDraft) =>
      Effect.gen(function* () {
        const senderDomain = domainOf(draft.senderEmail);
        const candidates = [...new Set(draft.recipients.map(domainOf))].filter(
          (domain) => domain !== senderDomain && !isManagedByGoogle(domain)
        );
        const checked = yield* Effect.forEach(
          candidates,
          (domain) =>
            Effect.map(receives(domain), (ok) => (ok ? [] : [domain])),
          { concurrency: DOMAIN_CONCURRENCY }
        );
        return new Set(checked.flat());
      });

    const contextFor = (
      session: Session,
      accountId: MailAccountId,
      draft: VerdictDraft
    ) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const senderDomain = domainOf(draft.senderEmail);
        const { suppressed, sent, recent, stored, unreachableDomains, unsafe } =
          yield* Effect.all(
            {
              suppressed: suppressions.active(accountId, draft.recipients, now),
              sent: store.sentAddressesSince(
                accountId,
                new Date(now.getTime() - Duration.toMillis(LAST_DAY))
              ),
              recent: failures.since(
                accountId,
                new Date(now.getTime() - Duration.toMillis(DELIVERY_WINDOW))
              ),
              stored: domains.get(session.organizationId, senderDomain),
              unreachableDomains: unreachable(draft),
              unsafe: webRisk.unsafe(draftLinks(draft)),
            },
            { concurrency: "unbounded" }
          );
        return {
          suppressed: new Set(suppressed.map((entry) => entry.address)),
          unreachableDomains,
          senderAuthFailing: Option.match(stored, {
            onNone: () => false,
            onSome: (domain) => authFailing(domain.checks),
          }),
          messagesLastDay: sent.length,
          externalRecipientsLastDay: new Set(
            sent
              .flatMap((message) => [
                ...parseAddressList(message.to),
                ...parseAddressList(message.cc),
              ])
              .map((recipient) => recipient.email)
              .filter((address) => domainOf(address) !== senderDomain)
          ),
          rejectingDomains: new Set(
            recent
              .filter((failure) => failure.class === "policy")
              .map((failure) => failure.receiver)
          ),
          unsafeLinks: unsafe,
        } satisfies VerdictContext;
      });

    const review = Effect.fn("SendVerdicts.review")(
      function* (
        session: Session,
        accountId: MailAccountId,
        draft: VerdictDraft,
        timeZone: string | undefined
      ) {
        const now = new Date(yield* Clock.currentTimeMillis);
        const checked = verdict(
          draft,
          yield* contextFor(session, accountId, draft)
        );
        const pace = yield* paceWarning(
          session,
          accountId,
          draft,
          timeZone ?? DEFAULT_TIME_ZONE,
          now
        );
        return pace === undefined
          ? checked
          : { ...checked, warnings: [...checked.warnings, pace] };
      },
      (effect, session, accountId) =>
        Effect.annotateLogs(effect, {
          organizationId: session.organizationId,
          accountId,
        })
    );

    return SendVerdicts.of({ review });
  })
);
