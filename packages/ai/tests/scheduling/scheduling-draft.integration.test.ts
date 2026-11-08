import { expect } from "bun:test";
import {
  insertCalendars,
  insertEvents,
} from "@avazal/contacts/testing/sealed-seed";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { Holds } from "@avazal/scheduling/services/holds";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { Drafts } from "../../src/services/drafts/drafts";
import { ProposalChecks } from "../../src/services/scheduling/proposal-checks";
import {
  classifyAndDraft,
  deliverReply,
  draftOf,
  runDraftJobs,
  type SeededThread,
  seedKnownThread,
} from "../drafts/draft-seed";
import { model, pipelineHarness } from "../pipeline/pipeline-harness";
import { grantCalendar, meetingRequest } from "./scheduling-seed";

const book = (seeded: SeededThread, start: Date, end: Date) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const calendarId = `cal_${seeded.accountId}`;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ organizationId: mailAccount.organizationId })
        .from(mailAccount)
        .where(eq(mailAccount.id, seeded.accountId))
    );
    const organizationId = account?.organizationId ?? "";
    yield* insertCalendars([
      {
        id: calendarId,
        organizationId,
        accountId: seeded.accountId,
        googleId: "primary",
        summary: "Primary",
        primary: true,
        timeZone: "UTC",
        updatedAt: new Date(),
      },
    ]);
    yield* insertEvents([
      {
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
      },
    ]);
  });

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

const markSent = (seeded: SeededThread) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [draft] = yield* Effect.promise(() =>
      db
        .select({ id: mailDraft.id, accountId: mailDraft.accountId })
        .from(mailDraft)
        .where(eq(mailDraft.threadId, seeded.threadId))
    );
    if (draft === undefined) {
      return;
    }
    const [cells] = yield* (yield* SealedTables).seal(MailDrafts, [
      { ...draft, status: { _tag: "Sent" as const, edited: false } },
    ]);
    yield* Effect.promise(() =>
      db
        .update(mailDraft)
        .set({ status: cells?.status, statusTag: "Sent" })
        .where(eq(mailDraft.id, draft.id))
    );
  });

const answerTimes = (
  seeded: SeededThread,
  id: string,
  text: string,
  reply: unknown
) =>
  Effect.gen(function* () {
    yield* grantCalendar(seeded);
    yield* askToMeet(seeded, `${id}-m2`);
    const offered = (yield* draftOf(seeded))?.proposedSlots?.slots ?? [];
    yield* markSent(seeded);
    yield* deliverReply(seeded, `${id}-m3`, text, 0);
    model.scriptAcceptance({ _tag: "Object", value: reply });
    yield* classifyAndDraft(seeded.accountId, `mmsg_${id}-m3`);
    return { offered, draft: yield* draftOf(seeded) };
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

    it.effect(
      "Thursday works! on the sent times records who picked which slot",
      () =>
        Effect.gen(function* () {
          const seeded = yield* seedKnownThread("schedule-accept");
          const prompts = model.acceptancePrompts().length;
          const scripted = (slot: { readonly start: Date }) => ({
            kind: "accepted",
            slotId: slot.start.toISOString(),
            request: null,
          });
          const first = yield* seedKnownThread("schedule-accept-probe");
          yield* grantCalendar(first);
          yield* askToMeet(first, "schedule-accept-probe-m2");
          const probe = (yield* draftOf(first))?.proposedSlots?.slots ?? [];
          const picked = probe[1] ?? probe[0];
          expect(picked).toBeDefined();
          if (!picked) {
            return;
          }
          const { draft } = yield* answerTimes(
            seeded,
            "schedule-accept",
            "Thursday works!",
            scripted(picked)
          );
          expect(model.acceptancePrompts().length).toBe(prompts + 1);
          expect(draft?.acceptance?.slot.start).toEqual(picked.start);
          expect(draft?.acceptance?.by).toBe("Maya Chen");
          expect(draft?.acceptance?.attendees).toContain("maya@fund.example");
          expect(draft?.acceptance?.conflict).toBe(false);
          expect(draft?.proposedSlots).toBeNull();
        })
    );

    it.effect("a counter proposal offers new times for the new request", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-counter");
        const counter = { ...meetingRequest(), durationMinutes: 45 };
        const { draft } = yield* answerTimes(
          seeded,
          "schedule-counter",
          "Neither works, how about Friday?",
          { kind: "counter", slotId: null, request: counter }
        );
        expect(draft?.acceptance).toBeNull();
        expect(draft?.proposedSlots?.request.durationMinutes).toBe(45);
        const slots = draft?.proposedSlots?.slots ?? [];
        expect(slots.length).toBeGreaterThan(0);
        for (const slot of slots) {
          expect(slot.end.getTime() - slot.start.getTime()).toBe(45 * 60_000);
        }
      })
    );

    it.effect("a declined reply records nothing and offers no times", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-declined");
        const { draft } = yield* answerTimes(
          seeded,
          "schedule-declined",
          "None of these work, sorry",
          { kind: "declined", slotId: null, request: null }
        );
        expect(draft?.acceptance).toBeNull();
        expect(draft?.proposedSlots).toBeNull();
      })
    );

    it.effect("a reply on a thread with no sent times is not classified", () =>
      Effect.gen(function* () {
        const seeded = yield* seedKnownThread("schedule-unsent");
        yield* grantCalendar(seeded);
        yield* askToMeet(seeded, "schedule-unsent-m2");
        const prompts = model.acceptancePrompts().length;
        yield* deliverReply(seeded, "schedule-unsent-m3", "Thursday works!");
        yield* classifyAndDraft(seeded.accountId, "mmsg_schedule-unsent-m3");
        expect(model.acceptancePrompts().length).toBe(prompts);
      })
    );
  }
);
