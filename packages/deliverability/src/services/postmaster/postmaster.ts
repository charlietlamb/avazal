import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import {
  MailAccounts,
  type SendingMailbox,
} from "@avazal/mail/repositories/accounts/mail-accounts";
import { toMailAccountId } from "@avazal/schema/mail/events";
import {
  type DomainHealth,
  hasCapability,
} from "@avazal/schema/mail/sending/deliverability";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { SendingDomain } from "../../domain/dns/records";
import {
  PostmasterPermissionMissing,
  SendingDomainNotFound,
} from "../../domain/errors";
import { domainOf } from "../../domain/health/domain-checks";
import { postmasterMailbox } from "../../domain/health/domain-health";
import {
  daysOf,
  METRICS,
  type PostmasterRecord,
  statsDates,
} from "../../domain/postmaster";
import {
  PostmasterProvider,
  type PostmasterReauth,
  type PostmasterUnavailable,
} from "../../ports/postmaster";
import { SendingDomains } from "../../repositories/sending-domains";
import { SendingHealth } from "../sending/sending-health";

export interface PostmasterShape {
  readonly pullAll: () => Effect.Effect<number>;
  readonly setup: (
    session: Session,
    domain: string,
    timeZone?: string
  ) => Effect.Effect<
    DomainHealth,
    | SendingDomainNotFound
    | PostmasterPermissionMissing
    | PostmasterReauth
    | PostmasterUnavailable
  >;
}

export class Postmaster extends Context.Tag(
  "@avazal/deliverability/Postmaster"
)<Postmaster, PostmasterShape>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const PostmasterLive = Layer.effect(
  Postmaster,
  Effect.gen(function* () {
    const provider = yield* PostmasterProvider;
    const domains = yield* SendingDomains;
    const mailboxes = yield* MailAccounts;
    const health = yield* SendingHealth;

    const pull = (mailbox: SendingMailbox, domain: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        const stats = yield* provider.stats(mailbox.id, domain, {
          dates: statsDates(at),
          metrics: METRICS,
        });
        const compliance = yield* provider.compliance(mailbox.id, domain);
        return {
          status: "verified",
          accountId: mailbox.id,
          days: daysOf(stats),
          ...(compliance ? { compliance } : {}),
          pulledAt: at,
        } satisfies PostmasterRecord;
      });

    const advance = (
      mailbox: SendingMailbox,
      domain: string,
      record: PostmasterRecord | null
    ) =>
      Effect.gen(function* () {
        if (record?.status === "verified") {
          return yield* pull(mailbox, domain);
        }
        const state =
          (yield* provider.domain(mailbox.id, domain)) ??
          (yield* provider.create(mailbox.id, domain));
        if (state === "verified") {
          return yield* pull(mailbox, domain);
        }
        const token =
          record?.status === "verifying" && record.token
            ? record.token
            : yield* provider.verificationToken(mailbox.id, domain);
        if ((yield* provider.verify(mailbox.id, domain)) === "verified") {
          return yield* pull(mailbox, domain);
        }
        return {
          status: "verifying",
          accountId: mailbox.id,
          token,
          days: [],
        } satisfies PostmasterRecord;
      }).pipe(
        Effect.catchTag("PostmasterForbidden", () =>
          Effect.succeed({
            status: "forbidden",
            accountId: mailbox.id,
            days: [],
          } satisfies PostmasterRecord)
        )
      );

    const sendingOf = (session: Session, domain: string) =>
      Effect.gen(function* () {
        yield* health.current(session, domain);
        const stored = yield* domains.get(session.organizationId, domain);
        return yield* Option.match(stored, {
          onNone: () => Effect.fail(new SendingDomainNotFound({ domain })),
          onSome: Effect.succeed,
        });
      });

    const setup = Effect.fn("Postmaster.setup")(
      function* (session: Session, domain: string, timeZone?: string) {
        const wanted = domain.trim().toLowerCase();
        const sending = yield* sendingOf(session, wanted);
        const on = (yield* mailboxes.sendingMailboxes(session)).filter(
          (mailbox) =>
            mailbox.provider === GMAIL_PROVIDER_ID &&
            domainOf(mailbox.email) === wanted
        );
        const mailbox = postmasterMailbox(on, sending.postmaster?.accountId);
        if (mailbox === undefined) {
          return yield* new SendingDomainNotFound({ domain: wanted });
        }
        const missing = new PostmasterPermissionMissing({
          capability: "postmaster",
          accountId: mailbox.id,
        });
        if (!hasCapability(mailbox.scope, "postmaster")) {
          return yield* missing;
        }
        const record = yield* advance(mailbox, wanted, sending.postmaster).pipe(
          Effect.catchTag("PostmasterScopeMissing", () => Effect.fail(missing))
        );
        yield* domains.savePostmaster(session.organizationId, wanted, record);
        yield* Effect.logInfo("postmaster updated").pipe(
          Effect.annotateLogs({ status: record.status })
        );
        return yield* health.current(session, wanted, timeZone);
      },
      (effect, session, domain) =>
        Effect.annotateLogs(effect, {
          organizationId: session.organizationId,
          domain,
        })
    );

    const pullOne = (sending: SendingDomain, all: readonly SendingMailbox[]) =>
      Effect.gen(function* () {
        const accountId = sending.postmaster?.accountId;
        const mailbox = all.find(
          (candidate) =>
            accountId !== undefined &&
            candidate.id === toMailAccountId(accountId) &&
            hasCapability(candidate.scope, "postmaster")
        );
        if (mailbox === undefined) {
          return false;
        }
        const record = yield* pull(mailbox, sending.domain);
        yield* domains.savePostmaster(
          sending.organizationId,
          sending.domain,
          record
        );
        return true;
      }).pipe(
        Effect.catchAllCause((cause) =>
          Effect.as(Effect.logWarning("postmaster pull failed", cause), false)
        ),
        Effect.annotateLogs({
          organizationId: sending.organizationId,
          domain: sending.domain,
        })
      );

    const pullAll = Effect.fn("Postmaster.pullAll")(function* () {
      const verified = yield* domains.verifiedPostmaster();
      const all = yield* mailboxes.sendingMailboxes();
      const pulled = yield* Effect.forEach(
        verified,
        (sending) => pullOne(sending, all),
        { concurrency: 4 }
      );
      return pulled.filter(Boolean).length;
    });

    return Postmaster.of({ pullAll, setup });
  })
);
