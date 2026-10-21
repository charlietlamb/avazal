import { expect } from "bun:test";
import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { Preferences } from "@avazal/scheduling/preferences";
import { TimeZone } from "@avazal/schema/scheduling";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { seedKnownThread } from "./draft-seed";
import { pipelineHarness } from "./pipeline-harness";

it.live(pipelineHarness(ReadyMessagesNoop), 60_000)("draft time zone", (it) => {
  it.effect(
    "uses the saved zone, else the zone remembered at sign-in, else UTC",
    () =>
      Effect.gen(function* () {
        const { session } = yield* seedKnownThread("time-zone");
        const preferences = yield* Preferences;
        const zone = preferences.timeZone(session.userId);
        expect(yield* zone).toBe(TimeZone.make("UTC"));

        yield* preferences.rememberTimeZone(
          session.userId,
          TimeZone.make("America/Los_Angeles")
        );
        expect(yield* zone).toBe(TimeZone.make("America/Los_Angeles"));

        yield* preferences.update(session.userId, {
          ...(yield* preferences.get(session.userId, Option.none())),
          timeZone: TimeZone.make("Europe/London"),
        });
        expect(yield* zone).toBe(TimeZone.make("Europe/London"));
      })
  );
});
