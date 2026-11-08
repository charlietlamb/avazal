import { expect } from "bun:test";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { ExternalId } from "@avazal/schema/chat/ids";
import { makeSession } from "@avazal/slack/auth/slack-session";
import { SlackConfig } from "@avazal/slack/config";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import { SlackWire, SlackWireLive } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted, Ref } from "effect";

const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.some("A0FAKEAPP"),
    appListed: true,
    canvasRichWrites: true,
    appToken: Option.none(),
    signingSecret: Option.none(),
    socketMode: false,
  }))
);

const Live = SlackWireLive.pipe(
  Layer.provideMerge(Layer.mergeAll(Config, RateBudgetsUnlimited)),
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
