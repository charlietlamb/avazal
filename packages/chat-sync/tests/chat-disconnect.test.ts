import { expect } from "bun:test";
import { Connections } from "@avazal/auth/connections/connections";
import {
  ChatProviders,
  makeChatProviders,
} from "@avazal/chat/ports/chat-provider";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatDeletion } from "@avazal/chat/repositories/accounts/chat-deletion";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  ChatAccountId,
  type ChatProviderId,
  ChatWorkspaceId,
} from "@avazal/schema/chat/ids";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { SlackConfig } from "@avazal/slack/config";
import { makeSlackProvider } from "@avazal/slack/provider/slack-provider";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted, Ref } from "effect";
import { DisconnectCredentials } from "../src/repositories/disconnect-credentials";
import {
  ChatDisconnect,
  ChatDisconnectLive,
} from "../src/services/connections/chat-disconnect";
import { ChatTokens } from "../src/services/connections/chat-tokens";

const ACCOUNT = ChatAccountId.make("chac_disconnect");
const SLACK: ChatProviderId = "slack";
const steps = Effect.runSync(Ref.make<readonly string[]>([]));
const tokenFails = Effect.runSync(Ref.make(false));
const botInstalled = Effect.runSync(Ref.make(false));
const sharedUser = Effect.runSync(Ref.make(false));
const missingUser = Effect.runSync(Ref.make(false));
const unlinkBot = Effect.runSync(Ref.make(false));
const revokeCountAtDeletion = Effect.runSync(Ref.make(0));
const revokeUnavailable = Effect.runSync(Ref.make(false));
const BOT_USER = "U0CONNECTBOT";

const record = (step: string) => Ref.update(steps, (all) => [...all, step]);

const unused = Effect.dieMessage("not used by disconnect");

const Accounts = Layer.succeed(
  ChatAccounts,
  ChatAccounts.of({
    authLinkOf: () => unused,
    byAuthAccount: () => unused,
    ensureWorkspace: () => unused,
    organizationRole: () => unused,
    providerOf: () => Effect.succeed(Option.some(SLACK)),
    requireReconnect: () => unused,
    upsertAccount: () => unused,
    upsertWorkspace: () => unused,
  })
);

const Deletion = Layer.effect(
  ChatDeletion,
  Effect.map(SlackFake, (fake) =>
    ChatDeletion.of({
      deleteWorkspace: () =>
        Effect.as(record("workspace deleted"), {
          accounts: 0,
          activityDone: 0,
          conversations: 0,
          drafts: 0,
          later: 0,
          memberships: 0,
          threadStates: 0,
          workspaces: 1,
        }),
      revokeAccount: () =>
        Effect.as(
          Effect.gen(function* () {
            const requests = yield* fake.requests();
            yield* Ref.set(
              revokeCountAtDeletion,
              requests.filter((request) => request.method === "auth.revoke")
                .length
            );
            yield* record("deleted");
          }),
          {
            accounts: 1,
            activityDone: 0,
            conversations: 0,
            drafts: 0,
            later: 0,
            memberships: 0,
            threadStates: 0,
            workspaces: 0,
          }
        ),
    })
  )
);

const Tokens = Layer.effect(
  ChatTokens,
  Effect.map(SlackFake, (fake) =>
    ChatTokens.of({
      accessToken: () =>
        Effect.gen(function* () {
          if (yield* Ref.get(missingUser)) {
            return yield* new AuthRevoked();
          }
          if (yield* Ref.get(tokenFails)) {
            return yield* new Transient({ reason: "token store down" });
          }
          return Redacted.make(yield* fake.grantToken(DEFAULT_WORKSPACE.alice));
        }),
    })
  )
);

const Grants = Layer.succeed(
  ChatBotGrants,
  ChatBotGrants.of({
    link: () => unused,
    find: () => unused,
    remove: () => unused,
    orphanedBy: () =>
      Effect.map(Ref.get(botInstalled), (installed) =>
        installed
          ? [
              {
                userId: "user",
                providerId: "slack-connect",
                providerAccountId: `T0:${BOT_USER}`,
              },
            ]
          : []
      ),
  })
);

const BotConnections = Layer.effect(
  Connections,
  Effect.map(SlackFake, (fake) =>
    Connections.of({
      accessToken: () =>
        Effect.map(fake.grantBotToken("A0CONNECT", BOT_USER), (token) =>
          Redacted.make(token)
        ),
      refreshAccessToken: () => unused,
      refreshToken: () => unused,
    })
  )
);

const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.none(),
    appListed: true,
    canvasRichWrites: true,
    appToken: Option.none(),
    signingSecret: Option.none(),
    socketMode: false,
  }))
);

const Providers = Layer.effect(
  ChatProviders,
  Effect.map(makeSlackProvider, (slack) =>
    makeChatProviders([
      {
        ...slack,
        revoke: (token) =>
          Effect.gen(function* () {
            if (yield* Ref.get(revokeUnavailable)) {
              return yield* new Transient({ reason: "network unavailable" });
            }
            yield* slack.revoke(token);
          }),
      },
    ])
  )
);

const Live = ChatDisconnectLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Accounts,
      Deletion,
      Tokens,
      Providers,
      Grants,
      BotConnections,
      Layer.succeed(
        DisconnectCredentials,
        DisconnectCredentials.of({
          linkedAccounts: () => Effect.succeed([ACCOUNT]),
          workspaceAccounts: () => Effect.succeed([ACCOUNT]),
          sharedUser: () => Ref.get(sharedUser),
          unlinkedToken: () =>
            Effect.map(Ref.get(unlinkBot), (installed) =>
              installed
                ? Option.some({
                    userId: "user",
                    providerId: "slack-connect",
                    accountId: `T0:${BOT_USER}`,
                  })
                : Option.none()
            ),
        })
      )
    )
  ),
  Layer.provideMerge(SlackWireLive),
  Layer.provideMerge(Layer.mergeAll(Config, RateBudgetsUnlimited)),
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.scoped(SlackFake, makeSlackFake()),
      FetchHttpClient.layer
    )
  )
);

const revokes = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.requests()),
  (requests) =>
    requests.filter((request) => request.method === "auth.revoke").length
);

const revokedBy = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.requests()),
  (requests) =>
    requests
      .filter((request) => request.method === "auth.revoke")
      .map((request) => request.tokenUserId)
);

it.live(Live)("ChatDisconnect", (it) => {
  it.effect("network failure does not prevent local deletion or unlink", () =>
    Effect.gen(function* () {
      yield* Ref.set(steps, []);
      yield* Ref.set(revokeUnavailable, true);
      yield* Ref.set(unlinkBot, true);
      const service = yield* ChatDisconnect;
      const result = yield* service.disconnect(ACCOUNT);
      yield* service.unlinkCredential("bot");
      yield* Ref.set(unlinkBot, false);
      yield* Ref.set(revokeUnavailable, false);
      expect(result.providerAccessRevoked).toBe(false);
      expect(yield* Ref.get(steps)).toEqual(["deleted"]);
    })
  );
  it.effect(
    "does not revoke a user token still used by another connection",
    () =>
      Effect.gen(function* () {
        yield* Ref.set(sharedUser, true);
        const before = yield* revokes;
        yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
        yield* Ref.set(sharedUser, false);
        expect(yield* revokes).toBe(before);
      })
  );

  it.effect("deletes an account with no remaining token", () =>
    Effect.gen(function* () {
      yield* Ref.set(steps, []);
      yield* Ref.set(missingUser, true);
      const outcome = yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
      yield* Ref.set(missingUser, false);
      expect(outcome.providerAccessRevoked).toBe(true);
      expect(yield* Ref.get(steps)).toEqual(["deleted"]);
    })
  );

  it.effect("revokes bots even when the user token cannot be read", () =>
    Effect.gen(function* () {
      yield* Ref.set(botInstalled, true);
      yield* Ref.set(tokenFails, true);
      const before = (yield* revokedBy).length;
      yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
      yield* Ref.set(botInstalled, false);
      yield* Ref.set(tokenFails, false);
      expect((yield* revokedBy).slice(before)).toEqual([BOT_USER]);
    })
  );

  it.effect("workspace removal revokes its connections before deletion", () =>
    Effect.gen(function* () {
      yield* Ref.set(steps, []);
      const before = yield* revokes;
      yield* (yield* ChatDisconnect).deleteWorkspace(
        ChatWorkspaceId.make("chws_workspace")
      );
      expect((yield* revokes) - before).toBe(1);
      expect((yield* Ref.get(revokeCountAtDeletion)) - before).toBe(1);
      expect(yield* Ref.get(steps)).toEqual(["deleted", "workspace deleted"]);
    })
  );

  it.effect("revokes a directly unlinked bot only when it is not shared", () =>
    Effect.gen(function* () {
      const service = yield* ChatDisconnect;
      const before = yield* revokes;
      yield* service.unlinkCredential("bot");
      expect(yield* revokes).toBe(before);
      yield* Ref.set(unlinkBot, true);
      yield* service.unlinkCredential("bot");
      yield* Ref.set(unlinkBot, false);
      expect((yield* revokes) - before).toBe(1);
    })
  );

  for (const error of ["invalid_auth", "token_revoked"]) {
    it.effect(`disconnects when Slack returns ${error}`, () =>
      Effect.gen(function* () {
        yield* Ref.set(steps, []);
        yield* (yield* SlackFake).refuseNext("auth.revoke", error);
        yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
        expect(yield* Ref.get(steps)).toEqual(["deleted"]);
      })
    );
  }
  it.effect("revokes the token at Slack before deleting local data", () =>
    Effect.gen(function* () {
      yield* Ref.set(steps, []);
      const before = yield* revokes;
      const outcome = yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
      expect((yield* revokes) - before).toBe(1);
      expect(outcome).toEqual({ providerAccessRevoked: true });
      expect(yield* Ref.get(steps)).toEqual(["deleted"]);
    })
  );

  it.effect(
    "revokes the Slack Connect bot token when its last grant goes",
    () =>
      Effect.gen(function* () {
        yield* Ref.set(steps, []);
        yield* Ref.set(botInstalled, true);
        const before = (yield* revokedBy).length;
        const outcome = yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
        yield* Ref.set(botInstalled, false);
        expect((yield* revokedBy).slice(before)).toEqual([
          BOT_USER,
          DEFAULT_WORKSPACE.alice,
        ]);
        expect(outcome).toEqual({ providerAccessRevoked: true });
        expect(yield* Ref.get(steps)).toEqual(["deleted"]);
      })
  );

  it.effect(
    "still deletes local data and reports when the revoke cannot run",
    () =>
      Effect.gen(function* () {
        yield* Ref.set(steps, []);
        yield* Ref.set(tokenFails, true);
        const before = yield* revokes;
        const outcome = yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
        yield* Ref.set(tokenFails, false);
        expect((yield* revokes) - before).toBe(0);
        expect(outcome).toEqual({ providerAccessRevoked: false });
        expect(yield* Ref.get(steps)).toEqual(["deleted"]);
      })
  );

  it.effect("reports when Slack rejects the revoke", () =>
    Effect.gen(function* () {
      yield* Ref.set(steps, []);
      const fake = yield* SlackFake;
      yield* fake.refuseNext("auth.revoke", "invalid_arguments");
      const outcome = yield* (yield* ChatDisconnect).disconnect(ACCOUNT);
      expect(outcome).toEqual({ providerAccessRevoked: false });
      expect(yield* Ref.get(steps)).toEqual(["deleted"]);
    })
  );
});
