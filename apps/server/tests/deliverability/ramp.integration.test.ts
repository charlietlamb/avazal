import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import type { ApiCall } from "../api-client";
import { apiHarness } from "../api-client";
import { signedIn } from "../send/send-api-calls";
import { TEST_RAMP } from "../worker/worker-harness";

const Harness = apiHarness({ enabled: true });
const DAY_MS = 86_400_000;
const NEW_CONTACTS = TEST_RAMP.startPerDay + 1;

const turnOnWarmUp = (call: ApiCall) =>
  call("/v1/mail/sending-health/avazal.test/warm-up?timeZone=UTC", {
    method: "POST",
    body: JSON.stringify({ enabled: true }),
  });

const sendToNewContact = (call: ApiCall, index: number) =>
  Effect.gen(function* () {
    const created = yield* call("/v1/mail/compose", {
      method: "POST",
      body: JSON.stringify({
        to: [`lead${index}@prospects.example`],
        cc: [],
        bcc: [],
        subject: `Intro ${index}`,
        body: "Hello.",
      }),
    });
    return yield* call(`/v1/mail/compose/${created.body.id}/send`, {
      method: "POST",
      body: JSON.stringify({ timeZone: "UTC" }),
    });
  });

const composeTo = (call: ApiCall, index: number) =>
  call("/v1/mail/compose", {
    method: "POST",
    body: JSON.stringify({
      to: [`lead${index}@prospects.example`],
      cc: [],
      bcc: [],
      subject: `Intro ${index}`,
      body: "Hello.",
    }),
  });

const verdictFor = (call: ApiCall, composeId: string) =>
  call("/v1/mail/sending-health/verdict", {
    method: "POST",
    body: JSON.stringify({ _tag: "compose", composeId, timeZone: "UTC" }),
  });

const warningIds = (body: { warnings: { id: string }[] }) =>
  body.warnings.map(({ id }) => id);

it.live(Harness, 120_000)("warm-up pace", (it) => {
  it.effect(
    "with warm-up on, the 21st new contact is told it's past the pace and still sends now",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        yield* turnOnWarmUp(call);
        const accepted = yield* Effect.forEach(
          Array.from({ length: NEW_CONTACTS - 1 }, (_, index) => index),
          (index) => sendToNewContact(call, index)
        );
        const next = yield* composeTo(call, NEW_CONTACTS);
        const checked = yield* verdictFor(call, next.body.id);
        const sent = yield* call(`/v1/mail/compose/${next.body.id}/send`, {
          method: "POST",
          body: JSON.stringify({ timeZone: "UTC" }),
        });
        const health = yield* call("/v1/mail/sending-health?timeZone=UTC");

        expect(
          [...accepted, sent].every(
            ({ status, body }) =>
              status === 202 &&
              Date.parse(body.sendAt) === Date.parse(body.undoUntil)
          )
        ).toBe(true);
        expect(checked.status).toBe(200);
        expect(warningIds(checked.body)).toEqual(["warm_up_pace"]);
        expect(checked.body.warnings[0].message).toBe(
          "You've written to 20 new people today, past this week's warm-up pace of 20. It still sends now."
        );
        const firstSendAt = Date.parse(accepted[0]?.body.sendAt ?? "");
        const startOfDay = Math.floor(firstSendAt / DAY_MS) * DAY_MS;
        expect(
          health.body.flatMap((domain: { ramps: unknown[] }) => domain.ramps)
        ).toEqual([
          {
            mailbox: "charlie@avazal.test",
            week: 1,
            weeks: 6,
            sentToday: 21,
            limitToday: 20,
            held: false,
            nextIncrease: {
              on: new Date(startOfDay + 7 * DAY_MS).toISOString(),
              perDay: 24,
            },
            endsOn: new Date(startOfDay + 42 * DAY_MS).toISOString(),
          },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "with warm-up off there is no pace note, and Send now moves a send-later to now",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        yield* call(
          "/v1/mail/sending-health/avazal.test/warm-up?timeZone=UTC",
          { method: "POST", body: JSON.stringify({ enabled: false }) }
        );
        yield* Effect.forEach(
          Array.from({ length: NEW_CONTACTS }, (_, index) => index),
          (index) => sendToNewContact(call, 100 + index)
        );
        const next = yield* composeTo(call, 200);
        const checked = yield* verdictFor(call, next.body.id);
        const later = new Date(Date.now() + DAY_MS);
        const scheduled = yield* call(`/v1/mail/compose/${next.body.id}/send`, {
          method: "POST",
          body: JSON.stringify({ timeZone: "UTC", sendAt: later }),
        });
        const before = Date.now();
        const moved = yield* call(
          `/v1/mail/outbox/${scheduled.body.outboxId}/send-now`,
          { method: "POST" }
        );

        expect(warningIds(checked.body)).toEqual([]);
        expect(Date.parse(scheduled.body.sendAt)).toBe(later.getTime());
        expect(moved.status).toBe(200);
        expect(Date.parse(moved.body.sendAt)).toBeLessThanOrEqual(Date.now());
        expect(Date.parse(moved.body.sendAt)).toBeGreaterThanOrEqual(
          before - 1000
        );
      }).pipe(Effect.scoped)
  );
});
