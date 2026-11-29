import { expect } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { Interaction } from "@avazal/schema/slack/interactions";
import { SlackConfig } from "@avazal/slack/config";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import {
  MessagePage,
  PostedMessage,
  ViewResult,
} from "@avazal/slack/schemas/responses";
import { runSocketMode } from "@avazal/slack/transport/socket-mode";
import { SlackWire, SlackWireLive } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import {
  Deferred,
  Duration,
  Effect,
  Fiber,
  Layer,
  Logger,
  Option,
  Redacted,
  Ref,
  Schema,
} from "effect";

const APP_TOKEN = "xapp-1-A0FAKEAPP-fake";
const penalties = Effect.runSync(Ref.make<readonly string[]>([]));

const NoBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: (key) => Ref.update(penalties, (list) => [...list, key.bucket]),
  })
);

const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.some("A0FAKEAPP"),
    appListed: true,
    canvasRichWrites: true,
    appToken: Option.some(Redacted.make(APP_TOKEN)),
    signingSecret: Option.none(),
    socketMode: true,
  }))
);

const Live = SlackWireLive.pipe(
  Layer.provideMerge(Layer.mergeAll(Config, NoBudget)),
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.scoped(SlackFake, makeSlackFake()),
      FetchHttpClient.layer
    )
  )
);

const postsSoFar = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.requests()),
  (requests) =>
    requests.filter((request) => request.method === "chat.postMessage").length
);

const caller = (token: string) => ({
  token: Redacted.make(token),
  teamId: DEFAULT_WORKSPACE.team,
});

it.live(Live)("SlackWire against slack-fake", (it) => {
  it.effect("decodes a successful call", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      const who = yield* (yield* SlackWire).call(
        "auth.test",
        {},
        AuthTest,
        caller(token)
      );
      expect([who.team_id, who.user_id]).toEqual([
        DEFAULT_WORKSPACE.team,
        DEFAULT_WORKSPACE.alice,
      ]);
    })
  );

  it.effect(
    "a revoked token is AuthRevoked and an unknown channel is an API error",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const wire = yield* SlackWire;
        const token = yield* fake.grantToken(DEFAULT_WORKSPACE.bob);
        const missing = yield* wire
          .call(
            "conversations.history",
            { channel: DEFAULT_WORKSPACE.secret },
            MessagePage,
            caller(token)
          )
          .pipe(Effect.flip);
        yield* fake.revoke(DEFAULT_WORKSPACE.bob);
        const revoked = yield* wire
          .call("auth.test", {}, AuthTest, caller(token))
          .pipe(Effect.flip);
        expect([missing._tag, revoked._tag]).toEqual([
          "SlackApiError",
          "AuthRevoked",
        ]);
      })
  );

  it.effect("a 429 penalizes the bucket and is retried after Retry-After", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      yield* fake.rateLimit("conversations.history", "1 second", { calls: 1 });
      const page = yield* (yield* SlackWire).call(
        "conversations.history",
        { channel: DEFAULT_WORKSPACE.general },
        MessagePage,
        caller(token)
      );
      expect(page.messages.length).toBeGreaterThan(0);
      expect(yield* Ref.get(penalties)).toContain(
        "tier3:conversations.history"
      );
    })
  );

  it.effect("a 200 ratelimited body penalizes the bucket like a 429", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      yield* fake.refuseNext("conversations.members", "ratelimited");
      const before = (yield* Ref.get(penalties)).length;
      const failure = yield* (yield* SlackWire)
        .call(
          "conversations.members",
          { channel: DEFAULT_WORKSPACE.general },
          AuthTest,
          caller(token)
        )
        .pipe(Effect.flip);
      expect(failure._tag).toBe("RateLimited");
      expect((yield* Ref.get(penalties)).slice(before)).toEqual([
        "tier4:conversations.members",
      ]);
    })
  );

  it.effect("a long Retry-After fails fast with RateLimited", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      yield* fake.rateLimit("users.list", "120 seconds", { calls: 5 });
      const failure = yield* (yield* SlackWire)
        .call("users.list", {}, AuthTest, caller(token))
        .pipe(Effect.flip);
      expect(failure._tag).toBe("RateLimited");
      expect(
        failure._tag === "RateLimited" && Duration.toSeconds(failure.retryAfter)
      ).toBe(120);
    })
  );

  it.effect("a 5xx is retried as transient", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      yield* fake.failNext("auth.test", 503);
      const who = yield* (yield* SlackWire).call(
        "auth.test",
        {},
        AuthTest,
        caller(token)
      );
      expect(who.user_id).toBe(DEFAULT_WORKSPACE.alice);
    })
  );

  it.effect(
    "a 5xx on a post is not retried and surfaces as an unknown outcome",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
        yield* fake.failNext("chat.postMessage", 503);
        const before = yield* postsSoFar;
        const failure = yield* (yield* SlackWire)
          .call(
            "chat.postMessage",
            { channel: DEFAULT_WORKSPACE.general, text: "once" },
            PostedMessage,
            caller(token)
          )
          .pipe(Effect.flip);
        expect(failure._tag).toBe("OutcomeUnknown");
        expect((yield* postsSoFar) - before).toBe(1);
      })
  );

  it.effect("a rate limited post is retried because Slack never ran it", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      yield* fake.rateLimit("chat.postMessage", "1 second", { calls: 1 });
      const posted = yield* (yield* SlackWire).call(
        "chat.postMessage",
        { channel: DEFAULT_WORKSPACE.general, text: "after the wait" },
        PostedMessage,
        caller(token)
      );
      expect(posted.ts.length).toBeGreaterThan(0);
    })
  );

  it.effect(
    "permission errors fail the call without treating the token as revoked",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const wire = yield* SlackWire;
        const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
        const tags = yield* Effect.forEach(
          ["no_permission", "team_access_not_granted", "org_login_required"],
          (error) =>
            fake.refuseNext("conversations.history", error).pipe(
              Effect.zipRight(
                wire
                  .call(
                    "conversations.history",
                    { channel: DEFAULT_WORKSPACE.general },
                    MessagePage,
                    caller(token)
                  )
                  .pipe(Effect.flip)
              ),
              Effect.map((failure) => failure._tag)
            )
        );
        expect(tags).toEqual([
          "SlackApiError",
          "SlackApiError",
          "SlackApiError",
        ]);
      })
  );

  it.effect("socket mode acks envelopes and hands over the event payload", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      const received = yield* Ref.make<readonly unknown[]>([]);
      const fiber = yield* Effect.fork(
        runSocketMode((payload) =>
          Ref.update(received, (list) => [...list, payload])
        )
      );
      yield* Effect.sleep("300 millis");
      const { envelope } = yield* fake.pushEvent({
        type: "reaction_added",
        user: DEFAULT_WORKSPACE.alice,
        reaction: "eyes",
        item: {
          type: "message",
          channel: DEFAULT_WORKSPACE.general,
          ts: "1.000001",
        },
        event_ts: "2.000002",
      });
      yield* Effect.sleep("300 millis");
      const payloads = yield* Ref.get(received);
      const acks = yield* fake.acks();
      yield* Fiber.interrupt(fiber);
      expect(payloads).toEqual([envelope]);
      expect(acks.length).toBe(1);
    })
  );

  it.effect("stopping socket mode interrupts handlers still running", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
      const started = yield* Deferred.make<void>();
      const stopped = yield* Deferred.make<void>();
      const fiber = yield* Effect.fork(
        runSocketMode(() =>
          Deferred.succeed(started, undefined).pipe(
            Effect.zipRight(Effect.never),
            Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
          )
        )
      );
      yield* Effect.sleep("300 millis");
      yield* fake.pushEvent({
        type: "reaction_added",
        user: DEFAULT_WORKSPACE.alice,
        reaction: "eyes",
        item: {
          type: "message",
          channel: DEFAULT_WORKSPACE.general,
          ts: "1.000001",
        },
        event_ts: "2.000003",
      });
      yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);
      expect(yield* Deferred.isDone(stopped)).toBe(true);
    })
  );
});

const HOME_VIEW = JSON.stringify({ type: "home", blocks: [] });

it.live(Live)("SlackWire bot surfaces against slack-fake", (it) => {
  it.effect(
    "SR-08 views methods are never retried and a 5xx surfaces as an unknown outcome",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const wire = yield* SlackWire;
        const bot = yield* fake.grantBotToken("A0FAKEAPP", "U0BOT");
        const tags = yield* Effect.forEach(
          [
            "views.publish",
            "views.open",
            "views.update",
            "chat.unfurl",
          ] as const,
          (method) =>
            Effect.gen(function* () {
              yield* fake.failNext(method, 503);
              const before = (yield* fake.requests()).filter(
                (request) => request.method === method
              ).length;
              const failure = yield* wire
                .call(
                  method,
                  { user_id: DEFAULT_WORKSPACE.alice, view: HOME_VIEW },
                  ViewResult,
                  caller(bot)
                )
                .pipe(Effect.flip);
              const after = (yield* fake.requests()).filter(
                (request) => request.method === method
              ).length;
              return [method, failure._tag, after - before] as const;
            })
        );
        expect(tags).toEqual([
          ["views.publish", "OutcomeUnknown", 1],
          ["views.open", "OutcomeUnknown", 1],
          ["views.update", "OutcomeUnknown", 1],
          ["chat.unfurl", "OutcomeUnknown", 1],
        ]);
      })
  );

  it.effect("an unknown trigger id is a Slack API error, not a retry", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const bot = yield* fake.grantBotToken("A0FAKEAPP", "U0BOT");
      const failure = yield* (yield* SlackWire)
        .call(
          "views.open",
          { trigger_id: "1.1.unknown", view: HOME_VIEW },
          ViewResult,
          caller(bot)
        )
        .pipe(Effect.flip);
      expect(failure).toMatchObject({
        _tag: "SlackApiError",
        error: "invalid_trigger_id",
      });
    })
  );

  it.effect(
    "SR-07 socket mode forwards an interaction and acks with the handler's reply",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
        const received = yield* Ref.make<readonly unknown[]>([]);
        const events = yield* Ref.make(0);
        const fiber = yield* Effect.fork(
          runSocketMode(
            () => Ref.update(events, (count) => count + 1),
            (payload) =>
              Ref.update(received, (list) => [...list, payload]).pipe(
                Effect.as({ response_action: "errors", errors: { a: "b" } })
              )
          )
        );
        yield* Effect.sleep("300 millis");
        const delivery = yield* fake.deliverInteraction({
          type: "block_actions",
          user: { id: DEFAULT_WORKSPACE.alice },
          actions: [
            {
              type: "button",
              action_id: "Call.1",
              block_id: "ask",
              value: "{}",
            },
          ],
        });
        yield* Fiber.interrupt(fiber);
        expect(delivery).toMatchObject({
          transport: "socket",
          reply: { response_action: "errors", errors: { a: "b" } },
        });
        expect(
          (yield* Ref.get(received)).map(
            (payload) => Schema.decodeUnknownSync(Interaction)(payload).type
          )
        ).toEqual(["block_actions"]);
        expect(yield* Ref.get(events)).toBe(0);
      })
  );

  it.effect(
    "a socket interaction slower than 2.5s is acked empty and logged as a warning",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.grantToken(DEFAULT_WORKSPACE.alice);
        const warnings = yield* Ref.make<readonly unknown[]>([]);
        const logger = Logger.make(({ logLevel, message }) => {
          if (logLevel._tag === "Warning") {
            Effect.runSync(Ref.update(warnings, (list) => [...list, message]));
          }
        });
        const fiber = yield* Effect.fork(
          runSocketMode(
            () => Effect.void,
            () => Effect.as(Effect.sleep("3 seconds"), { ignored: true })
          ).pipe(Effect.provide(Logger.replace(Logger.defaultLogger, logger)))
        );
        yield* Effect.sleep("300 millis");
        const delivery = yield* fake.deliverInteraction({
          type: "block_actions",
          user: { id: DEFAULT_WORKSPACE.alice },
          actions: [
            {
              type: "button",
              action_id: "Call.1",
              block_id: "ask",
              value: "{}",
            },
          ],
        });
        yield* Fiber.interrupt(fiber);
        expect(delivery).toMatchObject({
          transport: "socket",
          reply: undefined,
        });
        expect(yield* Ref.get(warnings)).toEqual([
          ["socket interaction acked empty after 2.5s"],
        ]);
      })
  );
});
