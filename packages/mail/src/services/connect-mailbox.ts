import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import { AccountHooks, type LinkedAccount } from "@avazal/auth/account-hooks";
import { makeId } from "@avazal/ids";
import { Clock, Context, Effect, Layer, Option, Runtime, Schema } from "effect";
import type { MailAccountId } from "../domain/account";
import { MailAccounts } from "../repositories/mail-accounts";
import { MailJobs } from "./mail-jobs";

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

export interface ConnectMailboxShape {
  readonly onAccountLinked: (
    account: LinkedAccount
  ) => Effect.Effect<MailAccountId | undefined>;
  readonly onAccountUnlinked: (account: LinkedAccount) => Effect.Effect<void>;
  readonly onAccountUpdated: (account: LinkedAccount) => Effect.Effect<void>;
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

    const onAccountLinked = (account: LinkedAccount) =>
      Effect.gen(function* () {
        if (account.providerId !== GMAIL_PROVIDER_ID) {
          return;
        }
        const id = (yield* makeId("macc")) as MailAccountId;
        const created = yield* mailboxes.create({
          id,
          userId: account.userId,
          authAccountId: account.id,
          provider: GMAIL_PROVIDER_ID,
          email: emailFromIdToken(account.idToken),
          now: yield* now,
        });
        if (!created) {
          yield* Effect.logWarning("gmail linked without an organization");
          return;
        }
        yield* backfill(created);
        return created;
      }).pipe(
        Effect.withSpan("ConnectMailbox.onAccountLinked"),
        Effect.annotateLogs({
          authAccountId: account.id,
          userId: account.userId,
        })
      );

    const onAccountUpdated = (account: LinkedAccount) =>
      Effect.gen(function* () {
        if (account.providerId !== GMAIL_PROVIDER_ID) {
          return;
        }
        const mailbox = yield* mailboxes.findByAuthAccount(account.id);
        if (!mailbox) {
          return yield* Effect.asVoid(onAccountLinked(account));
        }
        yield* mailboxes.clearTokenFailures(mailbox.id);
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
        const at = yield* now;
        yield* mailboxes.applySignal(mailbox.id, { _tag: "Disconnect" }, at);
        yield* mailboxes.detach(mailbox.id, at);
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

export const AccountHooksLive = Layer.effect(
  AccountHooks,
  Effect.gen(function* () {
    const connect = yield* ConnectMailbox;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    return AccountHooks.of({
      onLinked: (account) =>
        run(Effect.asVoid(connect.onAccountLinked(account))),
      onUpdated: (account) => run(connect.onAccountUpdated(account)),
      onUnlinking: (account) => run(connect.onAccountUnlinked(account)),
    });
  })
);
