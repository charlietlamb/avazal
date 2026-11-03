import { expect } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import {
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  TestClock,
} from "effect";
import { SlackConfig } from "../src/config";
import { makeSlackProvider } from "../src/slack-provider";
import { SlackWire, type SlackWireShape } from "../src/wire";

it.effect(
  "identity cache isolates tokens, expires, evicts and invalidates revocations",
  () =>
    Effect.gen(function* () {
      let identifies = 0;
      const call: SlackWireShape["call"] = (method, _params, schema, caller) =>
        Effect.gen(function* () {
          const user = Redacted.value(caller.token);
          if (method === "auth.test") {
            identifies += 1;
          }
          const payload =
            method === "auth.test"
              ? { team_id: "T1", user_id: user }
              : { team: { id: "T1", name: "Fixture" } };
          return yield* Schema.decodeUnknown(schema)(payload).pipe(
            Effect.orDie
          );
        });
      const provider = yield* makeSlackProvider.pipe(
        Effect.provide(
          Layer.mergeAll(
            FetchHttpClient.layer,
            Layer.succeed(SlackWire, { call }),
            Layer.succeed(SlackConfig, {
              apiUrl: "https://unused.invalid",
              appId: Option.none(),
              appListed: true,
              canvasRichWrites: true,
              appToken: Option.none(),
              botToken: Option.none(),
              signingSecret: Option.none(),
              socketMode: false,
            })
          )
        )
      );
      const first = Redacted.make("fixture-user-a");
      expect((yield* provider.describeWorkspace(first)).memberId).toBe(
        ExternalId.make("fixture-user-a")
      );
      yield* provider.describeWorkspace(Redacted.make("fixture-user-a"));
      expect(identifies).toBe(1);
      expect(
        (yield* provider.describeWorkspace(Redacted.make("fixture-user-b")))
          .memberId
      ).toBe(ExternalId.make("fixture-user-b"));
      expect(identifies).toBe(2);
      yield* TestClock.adjust(Duration.millis(300_001));
      yield* provider.describeWorkspace(first);
      expect(identifies).toBe(3);
      yield* provider.revoke(first);
      yield* provider.describeWorkspace(first);
      expect(identifies).toBe(4);
      for (let i = 0; i < 128; i++) {
        yield* provider.describeWorkspace(Redacted.make(`fixture-${i}`));
      }
      yield* provider.describeWorkspace(first);
      expect(identifies).toBe(133);
    })
);
