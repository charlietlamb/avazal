import {
  AccountHooks,
  type LinkedAccount,
  LinkRejected,
  type ResolveOrganization,
} from "@avazal/auth/account-hooks";
import { Cause, Effect, Exit, Runtime } from "effect";
import type {
  MailboxWithoutOrganization,
  WrongGoogleAccount,
} from "../domain/errors";
import { ConnectMailbox } from "../services/mailboxes/connect-mailbox";

type LinkFailure = MailboxWithoutOrganization | WrongGoogleAccount;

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
