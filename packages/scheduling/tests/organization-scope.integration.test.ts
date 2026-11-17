import { describe, expect } from "bun:test";
import { CalendarHarness } from "@avazal/calendar/testing/calendar-harness";
import { insertEvents } from "@avazal/contacts/testing/sealed-seed";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { NoCalendarTimeZone, PreferencesLive } from "../src/preferences";
import { calendarAccountOf } from "../src/repositories/calendar-accounts";
import { calendarBusy } from "../src/repositories/calendar-busy";
import { ownedDrafts } from "../src/repositories/owned-drafts";
import { AvailabilityLive } from "../src/services/availability";
import {
  ConfirmMeeting,
  ConfirmMeetingLive,
} from "../src/services/confirm-meeting";
import { ProposalsLive } from "../src/services/proposals";
import { seedCalendarDraft } from "./draft-seed";

const NOW = Date.parse("2026-04-15T12:00:00Z");
const SLOT = {
  start: new Date("2026-04-16T15:00:00Z"),
  end: new Date("2026-04-16T15:30:00Z"),
  label: "Thu 16 Apr 3pm GMT",
};
const Harness = ConfirmMeetingLive.pipe(
  Layer.provideMerge(ProposalsLive),
  Layer.provideMerge(AvailabilityLive),
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(NoCalendarTimeZone))),
  Layer.provideMerge(CalendarHarness)
);

describe("scheduling organization scope", () => {
  it.effect(
    "isolates accounts, busy times and drafts, and books only the draft account",
    () =>
      Effect.gen(function* () {
        const foreign = yield* seedCalendarDraft("scope-foreign", NOW, [SLOT]);
        const active = yield* seedCalendarDraft("scope-active", NOW, [SLOT]);
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ userId: active.userId })
            .where(eq(mailAccount.id, foreign.accountId))
        );
        const accounts = yield* calendarAccountOf;
        expect((yield* accounts(active)).accounts.map(({ id }) => id)).toEqual([
          active.accountId,
        ]);
        expect(
          (yield* accounts({ ...active, organizationId: "missing" })).accounts
        ).toEqual([]);
        yield* insertEvents([
          {
            id: "cevt_scope_foreign",
            organizationId: foreign.organizationId,
            accountId: foreign.accountId,
            calendarId: "ccal_scope-foreign",
            googleId: "foreign-busy",
            timeKind: "Timed",
            startsAt: SLOT.start,
            endsAt: SLOT.end,
            kind: "default",
            availability: "busy",
            status: "confirmed",
            title: "Foreign busy",
            attendees: [],
          },
        ]);
        const busy = yield* calendarBusy;
        const window = { start: SLOT.start.getTime(), end: SLOT.end.getTime() };
        expect(yield* busy(active, window)).toEqual([]);
        expect(
          yield* busy({ ...foreign, userId: active.userId }, window)
        ).toHaveLength(1);
        const drafts = yield* ownedDrafts;
        expect((yield* drafts(active, active.draftId)).id).toBe(active.draftId);
        expect((yield* Effect.flip(drafts(active, foreign.draftId)))._tag).toBe(
          "NoSuchElementException"
        );
        const meetings = yield* ConfirmMeeting;
        const invite = { draftId: foreign.draftId, force: true, attendees: [] };
        expect(
          (yield* Effect.flip(meetings.confirm(active, invite))).reason
        ).toBe("NoDraft");
        expect(
          (yield* Effect.flip(
            meetings.confirm(
              { ...active, userId: "foreign-user" },
              { ...invite, draftId: active.draftId }
            )
          )).reason
        ).toBe("NoDraft");
        expect(yield* meetings.meeting(active, foreign.draftId)).toBeNull();
        const sealed = yield* SealedTables;
        const draft = yield* drafts(active, active.draftId);
        if (draft.proposedSlots === null) {
          return yield* Effect.die("Expected proposed slots");
        }
        const [cells] = yield* sealed.seal(MailDrafts, [
          {
            id: active.draftId,
            accountId: active.accountId,
            acceptance: {
              messageId: "mmsg_scope-active",
              by: "Maya",
              request: draft.proposedSlots.request,
              slot: SLOT,
              attendees: [],
              conflict: false,
            },
          },
        ]);
        yield* Effect.promise(() =>
          db
            .update(mailDraft)
            .set({ acceptance: cells?.acceptance })
            .where(eq(mailDraft.id, active.draftId))
        );
        expect(
          yield* meetings.confirm(active, {
            ...invite,
            draftId: active.draftId,
            force: false,
          })
        ).toEqual({ start: SLOT.start, end: SLOT.end });
        const fake = yield* GmailFake;
        expect(yield* fake.calendar.invites()).toHaveLength(1);
        yield* Effect.promise(async () => {
          await db.insert(mailAccount).values({
            id: "macc_scope-alternative",
            organizationId: active.organizationId,
            userId: active.userId,
            provider: "gmail",
            status: "Live",
            scope: (
              await db
                .select()
                .from(mailAccount)
                .where(eq(mailAccount.id, foreign.accountId))
            )[0]?.scope,
            email: "alternative@example.com",
            createdAt: new Date(NOW),
            updatedAt: new Date(NOW),
          });
          await db
            .update(mailAccount)
            .set({ scope: "" })
            .where(eq(mailAccount.id, active.accountId));
        });
        expect(
          (yield* Effect.flip(
            meetings.confirm(active, { ...invite, draftId: active.draftId })
          )).reason
        ).toBe("NoCalendar");
        expect(yield* fake.calendar.invites()).toHaveLength(1);
        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ status: "Disconnected" })
            .where(eq(mailAccount.id, "macc_scope-alternative"))
        );
        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ status: "Disconnected" })
            .where(eq(mailAccount.id, active.accountId))
        );
        expect((yield* accounts(active)).accounts).toEqual([]);
        expect((yield* Effect.flip(drafts(active, active.draftId)))._tag).toBe(
          "NoSuchElementException"
        );
        expect(
          (yield* Effect.flip(
            meetings.confirm(active, { ...invite, draftId: active.draftId })
          )).reason
        ).toBe("NoDraft");
      }).pipe(Effect.provide(Harness))
  );
});
