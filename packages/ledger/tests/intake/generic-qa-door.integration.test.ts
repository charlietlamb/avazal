import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { HttpApp, HttpRouter } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import type { Door } from "../../src/intake/door";
import { DOOR_PATH, doorRoute } from "../../src/intake/door-route";
import { MapJob } from "../../src/intake/map-job";
import { signStandardWebhook } from "../../src/intake/schemes/standard-webhooks";
import { IntakeStore } from "../../src/intake/store/intake-store";
import {
  genericSource,
  intakeLayer,
  nowMillis,
  signed,
} from "../support/test-intake";
import { rows } from "../support/test-store";

const RUN = Date.now().toString(36);
const NEW_SECRET = "whsec_ZmFrZWZha2VmYWtlZmFrZWZha2VmYWtlZmFrZWZha2U=";
const OLD_SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const OTHER_SECRET = "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const post = (source: string, init: RequestInit) =>
  Effect.gen(function* () {
    const handler = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<Door>())(
      HttpRouter.empty.pipe(HttpRouter.post(DOOR_PATH, doorRoute))
    );
    return yield* Effect.promise(async () => {
      const response = await handler(
        new Request(`http://ledger.test/webhooks/in/${source}`, {
          method: "POST",
          ...init,
        })
      );
      return response.status;
    });
  });

const signedPost = (
  source: string,
  body: unknown,
  id: string,
  secret?: string
) =>
  Effect.flatMap(nowMillis, (now) => {
    const delivery = signed(body, id, now, secret);
    return post(source, { body: delivery.body, headers: delivery.headers });
  });

const drain = Effect.flatMap(MapJob, (job) => job.runOnce);

it.live(intakeLayer)("generic intake QA", (test) => {
  test.effect("rotation keeps the old secret and accepts the new one", () =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      const org = `org_qa_rotate_${RUN}`;
      const source = yield* genericSource(org);
      expect(
        yield* store.rotateSecret(org, source, Redacted.make(NEW_SECRET))
      ).toBe(true);
      expect(yield* signedPost(source, { a: 1 }, "r1", OLD_SECRET)).toBe(202);
      expect(yield* signedPost(source, { a: 1 }, "r2", NEW_SECRET)).toBe(202);
      expect(yield* signedPost(source, { a: 1 }, "r3", OTHER_SECRET)).toBe(401);
    })
  );

  test.effect("an oversized declared length is refused without reading", () =>
    Effect.gen(function* () {
      const source = yield* genericSource(`org_qa_len_${RUN}`);
      expect(
        yield* post(source, {
          body: "{}",
          headers: { "content-length": "99999999" },
        })
      ).toBe(413);
    })
  );

  test.effect("odd bodies never crash the door or the mapper", () =>
    Effect.gen(function* () {
      const org = `org_qa_bodies_${RUN}`;
      const source = yield* genericSource(org, {
        mapping: { version: "v1", type: "t", subject: "s:{$.a}", title: "x" },
      });
      const encoder = new TextEncoder();
      const bodies = [
        new Uint8Array([0xff, 0xfe, 0xfd]),
        encoder.encode("[1,2,3]"),
        encoder.encode("42"),
        encoder.encode(""),
        encoder.encode("a=1&b=2"),
        encoder.encode("[".repeat(100_000)),
      ];
      const statuses = yield* Effect.forEach(bodies, (body, index) =>
        Effect.flatMap(nowMillis, (now) => {
          const id = `odd${index}`;
          const timestamp = String(Math.floor(now / 1000));
          return post(source, {
            body,
            headers: {
              "content-type": "text/plain",
              "webhook-id": id,
              "webhook-timestamp": timestamp,
              "webhook-signature": signStandardWebhook(
                OLD_SECRET,
                id,
                timestamp,
                body
              ),
            },
          });
        })
      );
      expect(statuses).toEqual(bodies.map(() => 202));
      yield* drain;
      const states = yield* rows<{ state: string }>(
        sql`select state from ledger.deliveries where org_id = ${org}`
      );
      expect(states.every((row) => row.state !== "pending")).toBe(true);
    })
  );

  test.effect("a removal mid-queue is clean and the id then answers 404", () =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      const org = `org_qa_remove_${RUN}`;
      const source = yield* genericSource(org);
      expect(yield* signedPost(source, { a: 1 }, "p1")).toBe(202);
      expect(yield* store.removeSource(org, source)).toBe(true);
      yield* drain;
      expect(yield* signedPost(source, { a: 1 }, "p2")).toBe(404);
      expect(yield* store.removeSource(org, source)).toBe(false);
    })
  );

  test.effect("rotating a Slack source is refused", () =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      const org = `org_qa_slackrot_${RUN}`;
      const source = yield* genericSource(org, { kind: "slack", secrets: [] });
      expect(
        yield* store.rotateSecret(org, source, Redacted.make(NEW_SECRET))
      ).toBe(false);
    })
  );
});
