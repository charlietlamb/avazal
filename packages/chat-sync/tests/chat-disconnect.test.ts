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
import { ChatAccountId, type ChatProviderId } from "@avazal/schema/chat/ids";
import { Transient } from "@avazal/schema/providers/errors";
import { SlackConfig } from "@avazal/slack/config";
import { makeSlackProvider } from "@avazal/slack/provider/slack-provider";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted, Ref } from "effect";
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

const Deletion = Layer.succeed(
  ChatDeletion,
  ChatDeletion.of({
    deleteWorkspace: () => unused,
    revokeAccount: () =>
      Effect.as(record("deleted"), {
        accounts: 1,
        activityDone: 0,
        conversations: 0,
        drafts: 0,
        later: 0,
        memberships: 0,
        threadStates: 0,
        workspaces: 0,
      }),
  })
);

const Tokens = Layer.effect(
  ChatTokens,
  Effect.map(SlackFake, (fake) =>
    ChatTokens.of({
      accessToken: () =>
        Effect.flatMap(Ref.get(tokenFails), (fails) =>
          fails
            ? Effect.fail(new Transient({ reason: "token store down" }))
            : Effect.map(fake.grantToken(DEFAULT_WORKSPACE.alice), (token) =>
                Redacted.make(token)
              )
        ),
    })
  )
);

const Grants = Layer.succeed(
  ChatBotGrants,
  ChatBotGrants.of({
    link: () => unused,
    find: () => unused,
    forWorkspace: () => unused,
    remove: () => unused,
    botOf: () => unused,
    credentialOf: () => unused,
    refresh: () => unused,
    uninspected: () => unused,
    scopesIn: () => unused,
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
  Effect.map(makeSlackProvider, (slack) => makeChatProviders([slack]))
);

const Live = ChatDisconnectLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Accounts,
      Deletion,
      Tokens,
      Providers,
      Grants,
      BotConnections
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
