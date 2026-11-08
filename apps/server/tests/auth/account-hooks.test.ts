import { expect, test } from "bun:test";
import {
  ChatConnectAccountMismatch,
  ChatWithoutOrganization,
  ConnectChat,
  type ConnectChatShape,
} from "@avazal/chat-sync/services/connections/connect-chat";
import { Effect, Logger } from "effect";
import { makeChatAccountHooks } from "../../src/adapters/account-hooks";

const SLACK_ACCOUNT = {
  id: "acc_1",
  accountId: "U0LINKED",
  providerId: "slack-connect",
  userId: "user_1",
};

const rejectionOf = async (failure: ConnectChatShape["onLinked"]) => {
  const hooks = Effect.runSync(
    makeChatAccountHooks.pipe(
      Effect.provideService(
        ConnectChat,
        ConnectChat.of({ onLinked: failure, onUnlinking: () => Effect.void })
      ),
      Effect.provide(Logger.remove(Logger.defaultLogger))
    )
  );
  return await hooks
    .onLinked(SLACK_ACCOUNT, async () => "org_1")
    .then(
      () => undefined,
      (error: unknown) => error
    );
};

test("a Slack link for another account is rejected as wrong_account", async () => {
  expect(
    await rejectionOf(() => Effect.fail(new ChatConnectAccountMismatch()))
  ).toMatchObject({ _tag: "LinkRejected", code: "wrong_account" });
});

test("a Slack link without an active organization is rejected as no_organization", async () => {
  expect(
    await rejectionOf(() => Effect.fail(new ChatWithoutOrganization()))
  ).toMatchObject({ _tag: "LinkRejected", code: "no_organization" });
});

test("a Slack link that connects resolves", async () => {
  expect(await rejectionOf(() => Effect.succeed(undefined))).toBeUndefined();
});
