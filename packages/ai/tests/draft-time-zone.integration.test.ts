import { expect } from "bun:test";
import { mailScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { Preferences } from "@avazal/scheduling/preferences";
import { TimeZone } from "@avazal/schema/scheduling";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { draftContext } from "../src/repositories/draft-context";
import { seedKnownThread } from "./draft-seed";
import { pipelineHarness } from "./pipeline-harness";

it.live(pipelineHarness(ReadyMessagesNoop), 60_000)("draft time zone", (it) => {
  it.effect(
    "the draft context resolves the saved zone, else the one remembered at sign-in, else UTC",
    () =>
      Effect.gen(function* () {
        const { session, threadId } = yield* seedKnownThread("time-zone");
        const db = yield* Database;
        const preferences = yield* Preferences;
        const keyring = yield* scopedKeyring(mailScope);
        const zone = draftContext(db, keyring, {
          userId: session.userId,
          threadId,
        }).pipe(
          Effect.flatMap((context) =>
            preferences.timeZone(
              session.userId,
              context?.timeZones ?? { saved: null, signedIn: null }
            )
          )
        );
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
