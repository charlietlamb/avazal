import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiHarness } from "./api-client";
import { type Call, signedIn } from "./send-api-calls";
import { TEST_RAMP } from "./worker-harness";

const Harness = apiHarness({ enabled: true });
const DAY_MS = 86_400_000;
const NEW_CONTACTS = TEST_RAMP.startPerDay + 1;

const turnOnWarmUp = (call: Call) =>
  call("/v1/mail/sending-health/avazal.test/warm-up?timeZone=UTC", {
    method: "POST",
    body: JSON.stringify({ enabled: true }),
  });

const sendToNewContact = (call: Call, index: number) =>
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

it.live(Harness, 120_000)("ramp governor", (it) => {
  it.effect(
    "with warm-up on, the 21st new contact on day one is scheduled for the next working day, and replies send at once",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        yield* turnOnWarmUp(call);
        const started = Date.now();
        const accepted = yield* Effect.forEach(
          Array.from({ length: NEW_CONTACTS }, (_, index) => index),
          (index) => sendToNewContact(call, index)
        );
        const inbox = yield* call("/v1/mail/threads?tab=needs_reply");
        const target = inbox.body.threads.find(
          ({ subject }: { subject: string }) =>
            subject === "Re: Pilot contract redlines"
        );
        const detail = yield* call(`/v1/mail/threads/${target.id}`);
        const reply = yield* call(`/v1/mail/threads/${target.id}/reply`, {
          method: "POST",
          body: JSON.stringify({
            draftId: detail.body.draft.id,
            body: "Signing today.",
            gapValues: {},
            timeZone: "UTC",
          }),
        });
        const health = yield* call("/v1/mail/sending-health?timeZone=UTC");

        const sendAt = accepted.map(({ body }) => Date.parse(body.sendAt));
        const undoUntil = accepted.map(({ body }) =>
          Date.parse(body.undoUntil)
        );
        const nextMidnight = Math.floor(started / DAY_MS) * DAY_MS + DAY_MS;

        expect(accepted.map(({ status }) => status)).toEqual(
          Array.from({ length: NEW_CONTACTS }, () => 202)
        );
        expect(
          sendAt.slice(0, -1).every((at, index) => at === undoUntil[index])
        ).toBe(true);
        expect(sendAt.at(-1)).toBe(nextMidnight);
        expect(reply.status).toBe(202);
        expect(Date.parse(reply.body.sendAt)).toBe(
          Date.parse(reply.body.undoUntil)
        );
        const startOfDay = nextMidnight - DAY_MS;
        expect(
          health.body.flatMap((domain: { ramps: unknown[] }) => domain.ramps)
        ).toEqual([
          {
            mailbox: "charlie@avazal.test",
            week: 1,
            weeks: 6,
            sentToday: 20,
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
    "Send now moves a held send to now, and turning warm-up off sends new contacts at once",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
        yield* turnOnWarmUp(call);
        const accepted = yield* Effect.forEach(
          Array.from({ length: NEW_CONTACTS }, (_, index) => index),
          (index) => sendToNewContact(call, 100 + index)
        );
        const held = accepted.at(-1)?.body;
        const before = Date.now();
        const moved = yield* call(`/v1/mail/outbox/${held.outboxId}/send-now`, {
          method: "POST",
        });
        const off = yield* call(
          "/v1/mail/sending-health/avazal.test/warm-up?timeZone=UTC",
          { method: "POST", body: JSON.stringify({ enabled: false }) }
        );
        const unpaced = yield* sendToNewContact(call, 200);
        const on = yield* call(
          "/v1/mail/sending-health/avazal.test/warm-up?timeZone=UTC",
          { method: "POST", body: JSON.stringify({ enabled: true }) }
        );
        const repaced = yield* sendToNewContact(call, 201);

        expect(Date.parse(held.sendAt)).toBeGreaterThan(
          Date.parse(held.undoUntil)
        );
        expect(moved.status).toBe(200);
        expect(Date.parse(moved.body.sendAt)).toBeLessThanOrEqual(Date.now());
        expect(Date.parse(moved.body.sendAt)).toBeGreaterThanOrEqual(
          before - 1000
        );
        expect(off.status).toBe(200);
        expect(off.body).toMatchObject({ warmUp: false, ramps: [] });
        expect(Date.parse(unpaced.body.sendAt)).toBe(
          Date.parse(unpaced.body.undoUntil)
        );
        expect(on.body.warmUp).toBe(true);
        expect(Date.parse(repaced.body.sendAt)).toBeGreaterThan(
          Date.parse(repaced.body.undoUntil)
        );
      }).pipe(Effect.scoped)
  );
});
