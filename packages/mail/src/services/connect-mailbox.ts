import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import {
  AccountHooks,
  type LinkedAccount,
  LinkRejected,
  type ResolveOrganization,
} from "@avazal/auth/account-hooks";
import { makeBrandedId } from "@avazal/ids";
import {
  Cause,
  Clock,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  PubSub,
  Runtime,
  Schema,
} from "effect";
import { MailAccountId } from "../domain/account";
import {
  MailboxWithoutOrganization,
  WrongGoogleAccount,
} from "../domain/errors";
import { MailAccounts } from "../repositories/mail-accounts";
import { DisconnectMailbox } from "./disconnect-mailbox";
import { MailJobs } from "./mail-jobs";
import { MailboxReconnects } from "./mailbox-reconnects";

const IdTokenClaims = Schema.parseJson(
  Schema.Struct({ email: Schema.optional(Schema.String) })
);

const emailFromIdToken = (idToken: string | null | undefined) =>
  Option.fromNullable(idToken?.split(".")[1]).pipe(
    Option.flatMap((payload) =>
      Schema.decodeUnknownOption(IdTokenClaims)(
        Buffer.from(payload, "base64url").toString()
      )
    ),
    Option.flatMapNullable((claims) => claims.email),
    Option.getOrNull
  );

export type LinkOrganization = Effect.Effect<string | undefined>;

type LinkFailure = MailboxWithoutOrganization | WrongGoogleAccount;

const PERMISSION_WINDOW_MS = 10 * 60 * 1000;

export interface ConnectMailboxShape {
  readonly onAccountLinked: (
    account: LinkedAccount,
    organization: LinkOrganization
  ) => Effect.Effect<MailAccountId | undefined, LinkFailure>;
  readonly onAccountUnlinked: (account: LinkedAccount) => Effect.Effect<void>;
  readonly onAccountUpdated: (
    account: LinkedAccount,
    organization: LinkOrganization
  ) => Effect.Effect<void, LinkFailure>;
}

export class ConnectMailbox extends Context.Tag("@avazal/mail/ConnectMailbox")<
  ConnectMailbox,
  ConnectMailboxShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const ConnectMailboxLive = Layer.effect(
  ConnectMailbox,
  Effect.gen(function* () {
    const mailboxes = yield* MailAccounts;
    const jobs = yield* MailJobs;
    const reconnects = yield* MailboxReconnects;
    const disconnects = yield* DisconnectMailbox;
    const backfill = (accountId: MailAccountId) =>
      jobs
        .enqueue({ _tag: "BackfillPage", accountId, phase: "headers" })
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("backfill enqueue failed").pipe(
              Effect.annotateLogs({ accountId, reason: error.reason })
            )
          )
        );

    const checkSendingDomain = (accountId: MailAccountId) =>
      jobs
        .enqueue({ _tag: "CheckSendingDomains", accountId })
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("sending domain check enqueue failed").pipe(
              Effect.annotateLogs({ accountId, reason: error.reason })
            )
          )
        );

    const onAccountLinked = (
      account: LinkedAccount,
      organization: LinkOrganization
    ) =>
      Effect.gen(function* () {
        if (account.providerId !== GMAIL_PROVIDER_ID) {
          return;
        }
        const at = yield* now;
        const pending = yield* mailboxes.pendingPermission(
          account.userId,
          new Date(at.getTime() - PERMISSION_WINDOW_MS)
        );
        if (pending !== undefined) {
          yield* mailboxes.recordGrant(pending, null);
          return yield* new WrongGoogleAccount();
        }
        const organizationId = yield* organization;
        if (!organizationId) {
          return yield* new MailboxWithoutOrganization();
        }
        const id = yield* makeBrandedId(MailAccountId, "macc");
        const created = yield* mailboxes.create({
          id,
          organizationId,
          userId: account.userId,
          authAccountId: account.id,
          provider: GMAIL_PROVIDER_ID,
          email: emailFromIdToken(account.idToken),
          scope: account.scope ?? null,
          now: at,
        });
        if (!created) {
          return;
        }
        yield* PubSub.publish(reconnects, created);
        yield* backfill(created);
        yield* checkSendingDomain(created);
        return created;
      }).pipe(
        Effect.withSpan("ConnectMailbox.onAccountLinked"),
        Effect.annotateLogs({
          authAccountId: account.id,
          userId: account.userId,
        })
      );

    const onAccountUpdated = (
      account: LinkedAccount,
      organization: LinkOrganization
    ) =>
      Effect.gen(function* () {
        if (account.providerId !== GMAIL_PROVIDER_ID) {
          return;
        }
        const mailbox = yield* mailboxes.findByAuthAccount(account.id);
        if (!mailbox) {
          return yield* Effect.asVoid(onAccountLinked(account, organization));
        }
        yield* mailboxes.recordGrant(mailbox.id, account.scope ?? null);
        yield* mailboxes.clearTokenFailures(mailbox.id);
        yield* PubSub.publish(reconnects, mailbox.id);
        if (mailbox.status._tag === "ReauthRequired") {
          yield* mailboxes.applySignal(
            mailbox.id,
            { _tag: "Reconnected" },
            yield* now
          );
          yield* backfill(mailbox.id);
        }
      }).pipe(
        Effect.withSpan("ConnectMailbox.onAccountUpdated"),
        Effect.annotateLogs({ authAccountId: account.id })
      );

    const onAccountUnlinked = (account: LinkedAccount) =>
      Effect.gen(function* () {
        const mailbox = yield* mailboxes.findByAuthAccount(account.id);
        if (!mailbox) {
          return;
        }
        yield* disconnects.disconnect(mailbox.id);
        yield* mailboxes.remove(mailbox.id, yield* now);
      }).pipe(
        Effect.withSpan("ConnectMailbox.onAccountUnlinked"),
        Effect.annotateLogs({ authAccountId: account.id })
      );

    return ConnectMailbox.of({
      onAccountLinked,
      onAccountUpdated,
      onAccountUnlinked,
    });
  })
);

export const makeMailAccountHooks = Effect.gen(function* () {
  const connect = yield* ConnectMailbox;
  const runtime = yield* Effect.runtime<never>();
  const run = Runtime.runPromise(runtime);
  const linking = async <A>(
    account: LinkedAccount,
    effect: Effect.Effect<A, LinkFailure>
  ) => {
    const exit = await Runtime.runPromiseExit(runtime)(
      effect.pipe(
        Effect.catchTags({
          MailboxWithoutOrganization: () =>
            Effect.fail(new LinkRejected({ code: "no_organization" })),
          WrongGoogleAccount: () =>
            Effect.fail(new LinkRejected({ code: "wrong_account" })),
        }),
        Effect.tapErrorCause((cause) =>
          Effect.logError("mailbox link failed", cause)
        ),
        Effect.annotateLogs({
          authAccountId: account.id,
          userId: account.userId,
        })
      )
    );
    if (Exit.isFailure(exit)) {
      throw Cause.squash(exit.cause);
    }
  };
  const organizationOf = (resolve: ResolveOrganization) =>
    Effect.promise(resolve);
  return AccountHooks.of({
    onLinked: (account, organization) =>
      linking(
        account,
        connect.onAccountLinked(account, organizationOf(organization))
      ),
    onUpdated: (account, organization) =>
      linking(
        account,
        connect.onAccountUpdated(account, organizationOf(organization))
      ),
    onUnlinking: (account) => run(connect.onAccountUnlinked(account)),
  });
});

export const AccountHooksLive = Layer.effect(
  AccountHooks,
  makeMailAccountHooks
);
