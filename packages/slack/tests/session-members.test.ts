import { expect } from "bun:test";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import { ExternalId } from "@avazal/schema/chat-ids";
import { makeSlackFake, SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted, Ref } from "effect";
import { SlackConfig } from "../src/config";
import { AuthTest } from "../src/schemas/responses";
import { makeSession } from "../src/slack-session";
import { SlackWire, SlackWireLive } from "../src/wire";

const NoBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);

const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.some("A0FAKEAPP"),
    appListed: true,
    canvasRichWrites: true,
    appToken: Option.none(),
    botToken: Option.none(),
    signingSecret: Option.none(),
    socketMode: false,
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

const session = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const wire = yield* SlackWire;
  const http = yield* HttpClient.HttpClient;
  const token = Redacted.make(yield* fake.grantToken(DEFAULT_WORKSPACE.alice));
  return makeSession(
    {
      appListed: true,
      http,
      identify: (value) =>
        wire.call("auth.test", {}, AuthTest, { token: value, teamId: null }),
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
      wire,
    },
    token
  );
});

it.live(Live)("memberInfo against slack-fake", (it) => {
  it.effect("returns the member for a known user", () =>
    Effect.gen(function* () {
      const page = yield* (yield* session).memberInfo(
        ExternalId.make(DEFAULT_WORKSPACE.bob)
      );
      const [change] = page.changes;
      expect(
        change?._tag === "MemberUpserted" ? change.member.name : null
      ).toBe("Bob Baker");
    })
  );

  it.effect("turns user_not_found into a former member, never an error", () =>
    Effect.gen(function* () {
      const page = yield* (yield* session).memberInfo(
        ExternalId.make("U0NOBODY")
      );
      const [change] = page.changes;
      expect(
        change?._tag === "MemberUpserted" && [
          change.member.externalId,
          change.member.name,
          change.member.deleted,
        ]
      ).toEqual(["U0NOBODY", "Former member", true]);
    })
  );
});
