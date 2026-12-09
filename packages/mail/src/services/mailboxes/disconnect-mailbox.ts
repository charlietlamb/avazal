import type { MailAccountId } from "@avazal/schema/mail/events";
import {
  Cause,
  Context,
  Data,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import { MailProvider } from "../../ports/mail-provider";
import { MailAccounts } from "../../repositories/accounts/mail-accounts";

export interface MailboxRelease {
  readonly name: string;
  readonly release: (
    accountId: MailAccountId
  ) => Effect.Effect<void, { readonly _tag: string }>;
}

export class MailboxReleases extends Context.Tag(
  "@avazal/mail/MailboxReleases"
)<MailboxReleases, readonly MailboxRelease[]>() {}

export interface DisconnectMailboxShape {
  readonly disconnect: (accountId: MailAccountId) => Effect.Effect<void>;
}

export class DisconnectMailbox extends Context.Tag(
  "@avazal/mail/DisconnectMailbox"
)<DisconnectMailbox, DisconnectMailboxShape>() {}

class ReleaseTimedOut extends Data.TaggedError("ReleaseTimedOut") {}

const RELEASE_TIMEOUT = Duration.seconds(15);

const describeFailure = (cause: Cause.Cause<{ readonly _tag: string }>) =>
  Option.match(Cause.failureOption(cause), {
    onNone: () => "defect",
    onSome: (error) => error._tag,
  });

const releaseBestEffort =
  (accountId: MailAccountId) => (step: MailboxRelease) =>
    step.release(accountId).pipe(
      Effect.timeoutFail({
        duration: RELEASE_TIMEOUT,
        onTimeout: () => new ReleaseTimedOut(),
      }),
      Effect.catchAllCause((cause) =>
        Effect.logWarning("mailbox release failed").pipe(
          Effect.annotateLogs({
            step: step.name,
            reason: describeFailure(cause),
          })
        )
      )
    );

const makeDisconnectMailbox = Effect.gen(function* () {
  const mailboxes = yield* MailAccounts;
  const provider = yield* MailProvider;
  const releases = yield* MailboxReleases;

  const remoteSteps = (accountId: MailAccountId): readonly MailboxRelease[] => {
    const mailbox = provider.mailbox(accountId, "realtime");
    return [
      { name: "mail-watch", release: () => mailbox.stopWatch() },
      ...releases,
      { name: "provider-grant", release: () => mailbox.revokeAccess() },
    ];
  };

  const disconnect = (accountId: MailAccountId) =>
    Effect.gen(function* () {
      const started = yield* mailboxes.beginDisconnect(
        accountId,
        yield* DateTime.nowAsDate
      );
      if (!started) {
        return;
      }
      yield* Effect.forEach(
        remoteSteps(accountId),
        releaseBestEffort(accountId),
        { discard: true }
      );
      const now = yield* DateTime.nowAsDate;
      yield* mailboxes.applySignal(accountId, { _tag: "Disconnect" }, now);
    }).pipe(
      Effect.withSpan("DisconnectMailbox.disconnect"),
      Effect.annotateLogs({ accountId })
    );

  return DisconnectMailbox.of({ disconnect });
});

export const DisconnectMailboxLive = Layer.effect(
  DisconnectMailbox,
  makeDisconnectMailbox
);
