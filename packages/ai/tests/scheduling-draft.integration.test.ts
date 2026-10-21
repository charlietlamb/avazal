import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
} from "@avazal/db/schema";
import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { Holds } from "@avazal/scheduling/holds";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { Drafts } from "../src/services/drafts";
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
import { grantCalendar, meetingRequest } from "./scheduling-seed";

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
      "without a calendar grant the draft keeps the request, offers no times and leaves a gap",
      () =>
        Effect.gen(function* () {
          const seeded = yield* seedKnownThread("schedule-nocal");
          yield* askToMeet(seeded, "schedule-nocal-m2");
          const draft = yield* draftOf(seeded);
          expect(draft?.proposedSlots?.request).toEqual(meetingRequest());
          expect(draft?.proposedSlots?.slots).toEqual([]);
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

    it.effect("discarding a scheduling draft releases its holds", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-discard");
        yield* grantCalendar(seeded);
        yield* askToMeet(seeded, "schedule-discard-m2");
        const draft = yield* draftOf(seeded);
        expect(draft).toBeDefined();
        if (!draft) {
          return;
        }
        const holds = yield* Holds;
        const { userId } = seeded.session;
        const placed = yield* holds.hold(userId, draft.id, "3d");
        expect(placed.length).toBeGreaterThan(0);
        yield* (yield* Drafts).discard(seeded.session, draft.id);
        const after = yield* holds.forDraft(userId, draft.id);
        expect(after.map(({ state }) => state)).toEqual(
          placed.map(() => "Released")
        );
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
