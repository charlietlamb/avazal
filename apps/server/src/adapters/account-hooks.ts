import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import {
  AccountHooks,
  type AccountHooksShape,
  LinkRejected,
  type ResolveOrganization,
} from "@avazal/auth/account-hooks";
import { CHAT_PROVIDER_IDS } from "@avazal/auth/connections/chat-providers";
import { GITHUB_CONNECT_PROVIDER_ID } from "@avazal/auth/connections/github-provider";
import { ConnectChat } from "@avazal/chat-sync/services/connections/connect-chat";
import { makeMailAccountHooks } from "@avazal/mail/adapters/mail-account-hooks";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { Cause, Effect, Exit, Layer, Runtime } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";

export const makeChatAccountHooks = Effect.gen(function* () {
  const connect = yield* ConnectChat;
  const runtime = yield* Effect.runtime<never>();
  const link = async (
    account: Parameters<AccountHooksShape["onLinked"]>[0],
    organization: () => Promise<string | undefined>
  ) => {
    const exit = await Runtime.runPromiseExit(runtime)(
      connect.onLinked(account, Effect.promise(organization)).pipe(
        Effect.catchTag("ChatConnectAccountMismatch", () =>
          Effect.fail(new LinkRejected({ code: "wrong_account" }))
        ),
        Effect.catchTag("ChatWithoutOrganization", () =>
          Effect.fail(new LinkRejected({ code: "no_organization" }))
        ),
        Effect.tapErrorCause((cause) =>
          Effect.logError("chat link failed", cause)
        ),
        Effect.annotateLogs({ authAccountId: account.id })
      )
    );
    if (Exit.isFailure(exit)) {
      throw Cause.squash(exit.cause);
    }
  };
  const hooks: AccountHooksShape = {
    onLinked: link,
    onUpdated: link,
    onUnlinking: (account) =>
      Runtime.runPromise(runtime)(connect.onUnlinking(account.id)),
  };
  return hooks;
});

const resolvingOnce = (resolve: ResolveOrganization): ResolveOrganization => {
  let pending: ReturnType<ResolveOrganization> | undefined;
  return () => {
    pending ??= resolve();
    return pending;
  };
};

const makeGoogleLinkGate = Effect.gen(function* () {
  const features = yield* WorkspaceFeatures;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  const usesGoogle = (organizationId: string, userId: string) =>
    Effect.all(
      [
        features.enabled(
          OrganizationId.make(organizationId),
          "gmail",
          UserId.make(userId)
        ),
        features.enabled(
          OrganizationId.make(organizationId),
          "calendar",
          UserId.make(userId)
        ),
      ],
      { concurrency: "unbounded" }
    ).pipe(Effect.map((enabled) => enabled.some(Boolean)));
  const gated =
    (link: AccountHooksShape["onLinked"]): AccountHooksShape["onLinked"] =>
    async (account, organization) => {
      const resolve = resolvingOnce(organization);
      const organizationId = await resolve();
      if (
        organizationId !== undefined &&
        !(await run(usesGoogle(organizationId, account.userId)))
      ) {
        throw new LinkRejected({ code: "feature_off" });
      }
      return link(account, resolve);
    };
  return (hooks: AccountHooksShape): AccountHooksShape => ({
    onLinked: gated(hooks.onLinked),
    onUpdated: gated(hooks.onUpdated),
    onUnlinking: hooks.onUnlinking,
  });
});

export const AccountHooksLive = Layer.effect(
  AccountHooks,
  Effect.gen(function* () {
    const mail = yield* makeMailAccountHooks;
    const gmail = (yield* makeGoogleLinkGate)(mail);
    const chat = yield* makeChatAccountHooks;
    const work: AccountHooksShape = {
      onLinked: () => Promise.resolve(),
      onUpdated: () => Promise.resolve(),
      onUnlinking: () => Promise.resolve(),
    };
    const hooksFor = (providerId: string) => {
      if (providerId === GITHUB_CONNECT_PROVIDER_ID) {
        return work;
      }
      if (providerId === GMAIL_PROVIDER_ID) {
        return gmail;
      }
      return CHAT_PROVIDER_IDS.has(providerId) ? chat : mail;
    };
    return AccountHooks.of({
      onLinked: (account, organization) =>
        hooksFor(account.providerId).onLinked(account, organization),
      onUpdated: (account, organization) =>
        hooksFor(account.providerId).onUpdated(account, organization),
      onUnlinking: (account) =>
        hooksFor(account.providerId).onUnlinking(account),
    });
  })
);
