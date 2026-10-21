import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
} from "@avazal/db/schema";
import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { scopesFor } from "@avazal/schema/deliverability";
import type { MeetingRequest } from "@avazal/schema/meeting";
import { TimeZone } from "@avazal/schema/scheduling";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ProposalChecks } from "../src/services/proposal-checks";
import {
  classifyAndDraft,
  deliverReply,
  draftOf,
  runDraftJobs,
  type SeededThread,
  seedKnownThread,
} from "./draft-seed";
import { model, pipelineHarness } from "./pipeline-harness";

const DAY = 86_400_000;

const nextMonday = () => {
  const now = new Date();
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return midnight + ((8 - now.getUTCDay()) % 7 || 7) * DAY;
};

const isoDate = (millis: number) => new Date(millis).toISOString().slice(0, 10);

const meetingRequest = (): MeetingRequest => ({
  durationMinutes: 30,
  window: {
    from: isoDate(nextMonday()),
    to: isoDate(nextMonday() + 4 * DAY),
  },
  excludedDays: ["tuesday"],
  attendees: [],
  theirTimeZone: TimeZone.make("America/New_York"),
  confidence: 0.9,
});

const grantCalendar = (seeded: SeededThread) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const mine = eq(mailAccount.id, seeded.accountId);
      const [row] = await db
        .select({ scope: mailAccount.scope })
        .from(mailAccount)
        .where(mine);
      const scope = [row?.scope, ...scopesFor(["calendar"])]
        .filter(Boolean)
        .join(" ");
      await db.update(mailAccount).set({ scope }).where(mine);
    })
  );

const book = (seeded: SeededThread, start: Date, end: Date) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const calendarId = `cal_${seeded.accountId}`;
      const [account] = await db
        .select({ organizationId: mailAccount.organizationId })
        .from(mailAccount)
        .where(eq(mailAccount.id, seeded.accountId));
      const organizationId = account?.organizationId ?? "";
      await db
        .insert(calendarCalendar)
        .values({
          id: calendarId,
          organizationId,
          accountId: seeded.accountId,
          googleId: "primary",
          summary: "Primary",
          primary: true,
          timeZone: "UTC",
          updatedAt: new Date(),
        })
        .onConflictDoNothing();
      await db.insert(calendarEvent).values({
        id: `evt_${seeded.accountId}`,
        organizationId,
        accountId: seeded.accountId,
        calendarId,
        googleId: "booked",
        timeKind: "Timed",
        startsAt: start,
        endsAt: end,
        kind: "default",
        availability: "busy",
        status: "confirmed",
        title: "Booked",
        attendees: [],
      });
    })
  );

const askToMeet = (seeded: SeededThread, id: string) =>
  Effect.gen(function* () {
    yield* deliverReply(
      seeded,
      id,
      "Could we find 30 minutes next week for a call? Tuesday is out for me."
    );
    model.scriptMeeting({ _tag: "Object", value: meetingRequest() });
    return yield* classifyAndDraft(seeded.accountId, `mmsg_${id}`);
  });

const bodyOf = (draft: Effect.Effect.Success<ReturnType<typeof draftOf>>) =>
  draft?.status._tag === "Ready" ? draft.status.draft.body : "";

it.live(pipelineHarness(ReadyMessagesNoop), 60_000)(
  "scheduling drafts",
  (it) => {
    it.effect(
      "a meeting request becomes a draft offering free times from Availability, kept on regenerate",
      () =>
        Effect.gen(function* () {
          const seeded = yield* seedKnownThread("schedule");
          yield* grantCalendar(seeded);
          const extracted = model.meetingPrompts().length;
          const { jobs, results } = yield* askToMeet(seeded, "schedule-m2");
          expect(results).toContain("ready");
          expect(model.meetingPrompts().length).toBe(extracted + 1);

          const draft = yield* draftOf(seeded);
          const proposed = draft?.proposedSlots;
          expect(proposed?.request).toEqual(meetingRequest());
          const slots = proposed?.slots ?? [];
          expect(slots.length).toBeGreaterThan(0);
          for (const slot of slots) {
            expect(slot.start.getUTCDay()).not.toBe(2);
            expect(slot.end.getTime() - slot.start.getTime()).toBe(30 * 60_000);
            expect(slot.label).toContain(" / ");
            expect(bodyOf(draft)).toContain(slot.label);
          }

          yield* runDraftJobs(
            jobs.map((job) => ({ ...job, requestedAt: Date.now() }))
          );
          expect(model.meetingPrompts().length).toBe(extracted + 1);
          const regenerated = yield* draftOf(seeded);
          expect(regenerated?.proposedSlots?.request).toEqual(meetingRequest());
          expect(regenerated?.proposedSlots?.slots.length).toBeGreaterThan(0);
        })
    );

    it.effect(
      "without a calendar grant the draft offers no times and leaves a gap",
      () =>
        Effect.gen(function* () {
          const seeded = yield* seedKnownThread("schedule-nocal");
          yield* askToMeet(seeded, "schedule-nocal-m2");
          const draft = yield* draftOf(seeded);
          expect(draft?.proposedSlots).toBeNull();
          expect(model.prompts().at(-1)?.user).not.toContain("<times>");
        })
    );

    it.effect("a thread that is not about meeting skips extraction", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-plain");
        const extracted = model.meetingPrompts().length;
        yield* classifyAndDraft(seeded.accountId, "mmsg_schedule-plain-m1");
        expect(model.meetingPrompts().length).toBe(extracted);
        expect((yield* draftOf(seeded))?.proposedSlots).toBeNull();
      })
    );

    it.effect("booking an offered time marks it taken on the draft", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-booked");
        yield* grantCalendar(seeded);
        yield* askToMeet(seeded, "schedule-booked-m2");
        const [first] = (yield* draftOf(seeded))?.proposedSlots?.slots ?? [];
        expect(first).toBeDefined();
        if (!first) {
          return;
        }
        const checks = yield* ProposalChecks;
        expect(yield* checks.recheck(seeded.accountId)).toBe(0);
        yield* book(seeded, first.start, first.end);
        expect(yield* checks.recheck(seeded.accountId)).toBe(1);
        const draft = yield* draftOf(seeded);
        expect(draft?.proposedSlots?.taken.map(({ label }) => label)).toEqual([
          first.label,
        ]);
        expect(yield* checks.recheck(seeded.accountId)).toBe(0);
      })
    );
  }
);
