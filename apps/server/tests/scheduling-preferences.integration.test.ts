import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { browserSession } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { signUpAndOpen } from "./worker-harness";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";
const PATH = "/v1/scheduling/preferences";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
    yield* signUpAndOpen(session, email);
    return yield* apiClient(session);
  });

it.live(ApiHarness, 60_000)("scheduling preferences", (it) => {
  it.effect(
    "defaults to the browser time zone, then round-trips a saved week per user",
    () =>
      Effect.gen(function* () {
        const ada = yield* signedUp("ada@scheduling.test");
        const first = yield* ada(`${PATH}?timeZone=Europe/Paris`);
        expect(first.status).toBe(200);
        expect(first.body.timeZone).toBe("Europe/Paris");
        expect(first.body.holds).toBe("free");

        const saved = {
          ...first.body,
          workingHours: [
            { day: "monday", start: 540, end: 720 },
            { day: "monday", start: 840, end: 1080 },
          ],
          focusBlocks: [{ day: "wednesday", start: 540, end: 720 }],
          holds: "busy",
        };
        const put = yield* ada(PATH, {
          method: "PUT",
          body: JSON.stringify(saved),
        });
        expect(put.status).toBe(200);
        expect((yield* ada(`${PATH}?timeZone=Asia/Tokyo`)).body).toEqual(saved);

        const bob = yield* signedUp("bob@scheduling.test");
        expect((yield* bob(PATH)).body.holds).toBe("free");
      }).pipe(Effect.scoped)
  );

  it.effect("rejects an abbreviation and a range that ends first", () =>
    Effect.gen(function* () {
      const cy = yield* signedUp("cy@scheduling.test");
      const base = (yield* cy(PATH)).body;
      const zone = yield* cy(PATH, {
        method: "PUT",
        body: JSON.stringify({ ...base, timeZone: "EST" }),
      });
      expect(zone.status).toBe(400);
      const backwards = yield* cy(PATH, {
        method: "PUT",
        body: JSON.stringify({
          ...base,
          workingHours: [{ day: "monday", start: 1080, end: 540 }],
        }),
      });
      expect(backwards.status).toBe(400);
      expect((yield* cy(PATH)).body).toEqual(base);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "remembers the browser time zone sent at sign-in for drafts and defaults",
    () =>
      Effect.gen(function* () {
        const di = yield* signedUp("di@scheduling.test");
        const zone = "/v1/scheduling/time-zone";
        expect(
          (yield* di(zone, {
            method: "PUT",
            body: JSON.stringify({ timeZone: "EST" }),
          })).status
        ).toBe(400);
        expect(
          (yield* di(zone, {
            method: "PUT",
            body: JSON.stringify({ timeZone: "America/Los_Angeles" }),
          })).status
        ).toBe(204);
        expect((yield* di(PATH)).body.timeZone).toBe("America/Los_Angeles");
        expect((yield* di(`${PATH}?timeZone=Europe/Paris`)).body.timeZone).toBe(
          "Europe/Paris"
        );
      }).pipe(Effect.scoped)
  );
});
