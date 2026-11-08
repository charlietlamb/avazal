import { expect } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { ExternalId } from "@avazal/schema/chat/ids";
import { RateLimited } from "@avazal/schema/providers/errors";
import { makeSession } from "@avazal/slack/auth/slack-session";
import { SlackConfig } from "@avazal/slack/config";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import { SlackWire, SlackWireLive } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted, Ref } from "effect";

const REPLIES = 20;
const reservations = Effect.runSync(Ref.make(0));
const allowed = Effect.runSync(Ref.make(Number.POSITIVE_INFINITY));

const CountedBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () =>
      Effect.gen(function* () {
        const used = yield* Ref.getAndUpdate(
          reservations,
          (count) => count + 1
        );
        if (used >= (yield* Ref.get(allowed))) {
          return yield* new RateLimited({ retryAfter: Duration.seconds(60) });
        }
        return Duration.zero;
      }),
    penalize: () => Effect.void,
  })
);

const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.some("A0FAKEAPP"),
    appListed: false,
    canvasRichWrites: true,
    appToken: Option.none(),
    signingSecret: Option.none(),
    socketMode: false,
  }))
);

const Live = SlackWireLive.pipe(
  Layer.provideMerge(Layer.mergeAll(Config, CountedBudget)),
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.scoped(SlackFake, makeSlackFake()),
      FetchHttpClient.layer
    )
  )
);

const longThread = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const root = yield* fake.post({
    channel: DEFAULT_WORKSPACE.general,
    user: DEFAULT_WORKSPACE.alice,
    text: "root",
  });
  yield* Effect.forEach(
    Array.from({ length: REPLIES }, (_, index) => index),
    (index) =>
      fake.reply({
        channel: DEFAULT_WORKSPACE.general,
        user: DEFAULT_WORKSPACE.bob,
        text: `reply ${index}`,
        threadTs: root.ts,
      })
  );
  return ExternalId.make(root.ts);
});

const repliesOf = (rootId: ExternalId, limit: number) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const wire = yield* SlackWire;
    const http = yield* HttpClient.HttpClient;
    const token = Redacted.make(
      yield* fake.grantToken(DEFAULT_WORKSPACE.alice)
    );
    yield* Ref.set(reservations, 0);
    yield* Ref.set(allowed, limit);
    const session = makeSession(
      {
        appListed: false,
        http,
        identify: (value) =>
          wire.call("auth.test", {}, AuthTest, { token: value, teamId: null }),
        titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
        wire,
      },
      token
    );
    return yield* session.replies(
      ExternalId.make(DEFAULT_WORKSPACE.general),
      rootId
    );
  });

const upserted = (page: { readonly changes: readonly { _tag: string }[] }) =>
  page.changes.filter((change) => change._tag === "MessageUpserted").length;

it.live(Live)("thread replies against slack-fake", (it) => {
  it.effect("walks every page of a thread longer than one page", () =>
    Effect.gen(function* () {
      const rootId = yield* longThread;
      const page = yield* repliesOf(rootId, Number.POSITIVE_INFINITY);
      expect(upserted(page)).toBe(REPLIES + 1);
      expect(Option.isNone(page.next)).toBe(true);
    })
  );

  it.effect(
    "keeps the pages already read when the rate limit stops the walk",
    () =>
      Effect.gen(function* () {
        const rootId = yield* longThread;
        const page = yield* repliesOf(rootId, 1);
        expect(upserted(page)).toBe(15);
        expect(Option.isSome(page.next)).toBe(true);
      })
  );

  it.effect("fails when the rate limit stops the first page", () =>
    Effect.gen(function* () {
      const rootId = yield* longThread;
      const failure = yield* Effect.flip(repliesOf(rootId, 0));
      expect(failure._tag).toBe("RateLimited");
    })
  );
});
