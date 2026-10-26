import {
  Cause,
  Clock,
  Context,
  Data,
  Deferred,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import type { MailAccountId } from "../domain/account";
import { MailProvider } from "../ports/mail-provider";
import { MailAccounts } from "../repositories/mail-accounts";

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
const BINDING_TIMEOUT = Duration.seconds(5);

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

export const makeDisconnectMailbox = Effect.gen(function* () {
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
      const status = yield* mailboxes.status(accountId);
      if (status === undefined || status._tag === "Disconnected") {
        return;
      }
      yield* Effect.forEach(
        remoteSteps(accountId),
        releaseBestEffort(accountId),
        { discard: true }
      );
      const now = new Date(yield* Clock.currentTimeMillis);
      yield* mailboxes.applySignal(accountId, { _tag: "Disconnect" }, now);
    }).pipe(
      Effect.withSpan("DisconnectMailbox.disconnect"),
      Effect.annotateLogs({ accountId })
    );

  return DisconnectMailbox.of({ disconnect });
});

class DisconnectBinding extends Context.Tag("@avazal/mail/DisconnectBinding")<
  DisconnectBinding,
  Deferred.Deferred<DisconnectMailboxShape>
>() {}

/* Account hooks run inside Better Auth, while the remote steps read tokens
   through Better Auth, so the hooks get a handle that is bound once both exist. */
export const DisconnectMailboxHandle = Layer.effectContext(
  Effect.map(Deferred.make<DisconnectMailboxShape>(), (binding) =>
    Context.make(DisconnectBinding, binding).pipe(
      Context.add(
        DisconnectMailbox,
        DisconnectMailbox.of({
          disconnect: (accountId) =>
            Deferred.await(binding).pipe(
              Effect.timeout(BINDING_TIMEOUT),
              Effect.orDie,
              Effect.flatMap((bound) => bound.disconnect(accountId))
            ),
        })
      )
    )
  )
);

export const DisconnectMailboxBinding = Layer.effectDiscard(
  Effect.gen(function* () {
    const binding = yield* DisconnectBinding;
    yield* Deferred.succeed(binding, yield* makeDisconnectMailbox);
  })
);
