import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiHarness } from "./api-client";
import { type Call, signedIn } from "./send-api-calls";
import { TEST_RAMP } from "./worker-harness";

const Harness = apiHarness({ enabled: true });
const DAY_MS = 86_400_000;
const NEW_CONTACTS = TEST_RAMP.startPerDay + 1;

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
    "the 21st new contact on day one is scheduled for the next working day, and replies send at once",
    () =>
      Effect.gen(function* () {
        const call = yield* signedIn;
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
        const ramp = health.body
          .flatMap((domain: { items: { id: string }[] }) => domain.items)
          .find((item: { id: string }) => item.id === "ramp");
        expect(ramp).toMatchObject({
          state: "watch",
          detail:
            "Week 1 of 6, 20 of 20 new contacts today. Avazal paces mail to people you haven't written to before, so receivers learn to trust you.",
        });
      }).pipe(Effect.scoped)
  );
});
