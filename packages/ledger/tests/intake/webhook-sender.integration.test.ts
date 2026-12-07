import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schedule } from "effect";
import { Door } from "../../src/intake/door";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { WEBHOOK_NAME } from "../../src/sources/generic/webhook-name";
import {
  genericSource,
  intakeLayer,
  nowMillis,
  signed,
} from "../support/test-intake";
import { brandLogo } from "../support/test-senders";

const RUN = Date.now().toString(36);

const deploy = (url: string) => ({
  type: "deploy.finished",
  deployment: { id: "dep_1", url },
});

const receive = (source: string, body: unknown, id: string) =>
  Effect.flatMap(Effect.zip(Door, nowMillis), ([door, now]) =>
    door.receive(source, signed(body, id, now))
  );

const named = (org: string, source: string) =>
  Effect.flatMap(IntakeStore, (store) => store.source(org, source)).pipe(
    Effect.map(Option.getOrThrow),
    Effect.filterOrFail((record) => record.sender?.logo !== undefined),
    Effect.retry(Schedule.spaced("20 millis").pipe(Schedule.upTo("5 seconds")))
  );

it.live(intakeLayer)("webhook sender naming", (test) => {
  test.effect("the first delivery names and brands a default webhook", () =>
    Effect.gen(function* () {
      const org = `org_sender_default_${RUN}`;
      const source = yield* genericSource(org, { name: WEBHOOK_NAME });
      yield* receive(source, deploy("https://app.railway.app/d/1"), "s1");
      const record = yield* named(org, source);
      expect(record.name).toBe("Railway");
      expect(record.sender).toEqual({
        domain: "railway.app",
        name: "Railway",
        logo: brandLogo("railway.app"),
      });

      yield* receive(source, deploy("https://render.com/d/2"), "s2");
      const again = yield* named(org, source);
      expect(again.name).toBe("Railway");
      expect(again.sender?.domain).toBe("railway.app");
    })
  );

  test.effect("a name the user set is kept", () =>
    Effect.gen(function* () {
      const org = `org_sender_custom_${RUN}`;
      const source = yield* genericSource(org, { name: "Deploys" });
      yield* receive(source, deploy("https://app.railway.app/d/1"), "c1");
      const record = yield* named(org, source);
      expect(record.name).toBe("Deploys");
      expect(record.sender?.logo).toBe(brandLogo("railway.app"));
    })
  );
});
