import { expect, test } from "bun:test";
import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { ConnectChat } from "@avazal/chat-sync/services/connections/connect-chat";
import { ConnectMailbox } from "@avazal/mail/services/mailboxes/connect-mailbox";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import type { WorkspaceFeature } from "@avazal/schema/workspace-features";
import { Effect, Layer, Ref } from "effect";
import { AccountHooksLive } from "../../src/adapters/account-hooks";
import { WorkspaceFeatures } from "../../src/workspace-features/workspace-features";

const ACCOUNT = {
  id: "acc_google",
  accountId: "google_user",
  providerId: GMAIL_PROVIDER_ID,
  userId: UserId.make("user_test"),
};

const hooksWith = (allowed: WorkspaceFeature) =>
  Effect.gen(function* () {
    const checked = yield* Ref.make<
      readonly {
        readonly organizationId: OrganizationId;
        readonly feature: WorkspaceFeature;
        readonly userId: UserId | undefined;
      }[]
    >([]);
    const linked = yield* Ref.make(0);
    const connect = Ref.update(linked, (count) => count + 1);
    const hooks = yield* AccountHooks.pipe(
      Effect.provide(AccountHooksLive),
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(WorkspaceFeatures, {
            current: () => Effect.dieMessage("unused"),
            require: () => Effect.dieMessage("unused"),
            enabled: (organizationId, feature, userId) =>
              Ref.update(checked, (calls) => [
                ...calls,
                { organizationId, feature, userId },
              ]).pipe(
                Effect.as(userId === ACCOUNT.userId && feature === allowed)
              ),
          }),
          Layer.succeed(ConnectMailbox, {
            onAccountLinked: () => Effect.as(connect, undefined),
            onAccountUpdated: () => connect,
            onAccountUnlinked: () => Effect.void,
          }),
          Layer.succeed(ConnectChat, {
            onLinked: () => Effect.succeed(undefined),
            onUnlinking: () => Effect.void,
          })
        )
      )
    );
    return { hooks, checked, linked };
  });

test.each([
  "onLinked",
  "onUpdated",
] as const)("%s checks Google features for the account owner", async (method) => {
  const { hooks, checked, linked } = await Effect.runPromise(
    hooksWith("calendar")
  );
  await hooks[method](ACCOUNT, () => Promise.resolve("org_test"));
  expect(Effect.runSync(Ref.get(checked))).toEqual([
    {
      organizationId: OrganizationId.make("org_test"),
      feature: "gmail",
      userId: ACCOUNT.userId,
    },
    {
      organizationId: OrganizationId.make("org_test"),
      feature: "calendar",
      userId: ACCOUNT.userId,
    },
  ]);
  expect(Effect.runSync(Ref.get(linked))).toBe(1);
});

test("a Google link without either feature is rejected before connecting", async () => {
  const { hooks, linked } = await Effect.runPromise(hooksWith("assistant"));
  const rejected = await hooks
    .onLinked(ACCOUNT, () => Promise.resolve("org_test"))
    .then(
      () => undefined,
      (error: unknown) => error
    );
  expect(rejected).toMatchObject({ _tag: "LinkRejected", code: "feature_off" });
  expect(Effect.runSync(Ref.get(linked))).toBe(0);
});
