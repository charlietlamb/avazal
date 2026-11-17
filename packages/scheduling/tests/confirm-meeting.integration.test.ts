import { describe, expect } from "bun:test";
import { CalendarProvider } from "@avazal/calendar/ports/calendar-provider";
import { CalendarHarness } from "@avazal/calendar/testing/calendar-harness";
import { insertEvents } from "@avazal/contacts/testing/sealed-seed";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { MeetingRequest } from "@avazal/schema/calendar/meeting";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { meetingEventId } from "../src/domain/meeting-event";
import { NoCalendarTimeZone, PreferencesLive } from "../src/preferences";
import { AvailabilityLive } from "../src/services/availability";
import {
  ConfirmMeeting,
  ConfirmMeetingLive,
} from "../src/services/confirm-meeting";
import { ProposalsLive } from "../src/services/proposals";
import { MEETING_SUBJECT, seedCalendarDraft } from "./draft-seed";

const NOW = Date.parse("2026-04-15T12:00:00Z");
const SLOTS = [14, 15, 16].map((hour) => ({
  start: new Date(`2026-04-16T${hour}:00:00Z`),
  end: new Date(`2026-04-16T${hour}:30:00Z`),
  label: `Thu 16 Apr ${hour - 12}pm GMT`,
}));
const PICKED = SLOTS[1] ?? SLOTS[0];
const MAYA = "maya@fund.example";
const REQUEST = Schema.decodeUnknownSync(MeetingRequest)({
  durationMinutes: 30,
  window: { from: "2026-04-16", to: "2026-04-16" },
  excludedDays: [],
  attendees: [],
  theirTimeZone: null,
  confidence: 0.9,
});

const Harness = ConfirmMeetingLive.pipe(
  Layer.provideMerge(ProposalsLive),
  Layer.provideMerge(AvailabilityLive),
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(NoCalendarTimeZone))),
  Layer.provideMerge(CalendarHarness)
);

const invite = (
  draftId: string,
  force = false,
  attendees: readonly string[] = [MAYA]
) => ({ draftId, force, attendees });

const test = (
  name: string,
  body: Effect.Effect<void, unknown, Layer.Layer.Success<typeof Harness>>
) => it.effect(name, () => body.pipe(Effect.provide(Harness)));

const accepted = (slug: string, attendees: readonly string[] = [MAYA]) =>
  Effect.gen(function* () {
    const seeded = yield* seedCalendarDraft(slug, NOW, SLOTS);
    const db = yield* Database;
    const [cells] = yield* (yield* SealedTables).seal(MailDrafts, [
      {
        id: seeded.draftId,
        accountId: seeded.accountId,
        acceptance: {
          messageId: `mmsg_${slug}_reply`,
          by: "Maya Patel",
          request: REQUEST,
          slot: PICKED as (typeof SLOTS)[number],
          attendees,
          conflict: false,
        },
      },
    ]);
    yield* Effect.promise(() =>
      db
        .update(mailDraft)
        .set({ acceptance: cells?.acceptance })
        .where(eq(mailDraft.id, seeded.draftId))
    );
    return seeded;
  });

const liveEvents = (accountId: MailAccountId, calendarId: string) =>
  Effect.flatMap(CalendarProvider, (google) =>
    google.events(
      accountId,
      calendarId,
      {
        _tag: "Window",
        timeMin: new Date("2026-04-16T00:00:00Z"),
        timeMax: new Date("2026-04-17T00:00:00Z"),
      },
      Option.none()
    )
  ).pipe(
    Effect.map((page) =>
      page.items.filter((item) => item.status !== "cancelled")
    )
  );

const book = (accountId: string, calendarId: string, googleId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ organizationId: mailAccount.organizationId })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId))
    );
    yield* insertEvents([
      {
        id: `evt_${googleId}_${accountId}`,
        organizationId: account?.organizationId ?? "",
        accountId,
        calendarId,
        googleId,
        timeKind: "Timed",
        startsAt: PICKED?.start ?? new Date(NOW),
        endsAt: PICKED?.end ?? new Date(NOW),
        kind: "default",
        availability: "busy",
        status: "confirmed",
        title: "Booked",
        attendees: [],
      },
    ]);
  });

describe("ConfirmMeeting", () => {
  test(
    "Send invite books the picked slot with a Meet link and invites the guests",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, ...viewer } =
        yield* accepted("confirm-basic");
      const meeting = yield* (yield* ConfirmMeeting).confirm(
        viewer,
        invite(draftId)
      );
      expect(meeting).toEqual({ start: PICKED?.start, end: PICKED?.end });
      const events = yield* liveEvents(accountId, calendarId);
      expect(events).toHaveLength(1);
      expect(events[0]?.id).toBe(
        meetingEventId(draftId, PICKED?.start ?? new Date(NOW))
      );
      expect(events[0]?.summary).toBe(MEETING_SUBJECT);
      expect(events[0]?.attendees?.map(({ email }) => email)).toEqual([MAYA]);
      expect(events[0]?.hangoutLink).toBeDefined();
      const invites = yield* (yield* GmailFake).calendar.invites();
      expect(invites).toEqual([
        { eventId: events[0]?.id ?? "", attendees: [MAYA] },
      ]);
    })
  );

  test(
    "clicking Send invite twice sends exactly one invite",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, ...viewer } =
        yield* accepted("confirm-twice");
      const confirm = yield* ConfirmMeeting;
      yield* Effect.all(
        [
          confirm.confirm(viewer, invite(draftId)),
          confirm.confirm(viewer, invite(draftId)),
        ],
        { concurrency: 2 }
      );
      yield* confirm.confirm(viewer, invite(draftId));
      expect(yield* liveEvents(accountId, calendarId)).toHaveLength(1);
      expect(yield* (yield* GmailFake).calendar.invites()).toHaveLength(1);
    })
  );

  test(
    "a second recipient on Cc is invited too",
    Effect.gen(function* () {
      const { draftId, ...viewer } = yield* accepted("confirm-cc", [
        MAYA,
        "sam@fund.example",
      ]);
      yield* (yield* ConfirmMeeting).confirm(
        viewer,
        invite(draftId, false, [MAYA, "Sam <sam@fund.example>"])
      );
      const [sent] = yield* (yield* GmailFake).calendar.invites();
      expect(sent?.attendees).toEqual([MAYA, "sam@fund.example"]);
    })
  );

  test(
    "only the attendees the user kept get the Google invite",
    Effect.gen(function* () {
      const { draftId, ...viewer } = yield* accepted("confirm-edited", [
        MAYA,
        "sam@fund.example",
      ]);
      yield* (yield* ConfirmMeeting).confirm(viewer, invite(draftId));
      const [sent] = yield* (yield* GmailFake).calendar.invites();
      expect(sent?.attendees).toEqual([MAYA]);
    })
  );

  test(
    "a slot booked since the reply refuses to send until forced",
    Effect.gen(function* () {
      const { accountId, draftId, ...viewer } =
        yield* accepted("confirm-conflict");
      yield* book(accountId, "ccal_confirm-conflict", "booked");
      const confirm = yield* ConfirmMeeting;
      const refused = yield* Effect.flip(
        confirm.confirm(viewer, invite(draftId))
      );
      expect(refused.reason).toBe("Conflict");
      expect(yield* (yield* GmailFake).calendar.invites()).toHaveLength(0);
      const forced = yield* confirm.confirm(viewer, invite(draftId, true));
      expect(forced.start).toEqual(PICKED?.start);
      expect(yield* (yield* GmailFake).calendar.invites()).toHaveLength(1);
    })
  );

  test(
    "a draft reads as booked once its invite has synced back",
    Effect.gen(function* () {
      const { accountId, draftId, ...viewer } =
        yield* accepted("confirm-synced");
      const confirm = yield* ConfirmMeeting;
      expect(yield* confirm.meeting(viewer, draftId)).toBeNull();
      yield* book(
        accountId,
        "ccal_confirm-synced",
        meetingEventId(draftId, PICKED?.start ?? new Date(NOW))
      );
      expect(yield* confirm.meeting(viewer, draftId)).toEqual({
        start: PICKED?.start,
        end: PICKED?.end,
      });
      expect(
        yield* confirm.meeting({ ...viewer, userId: "someone-else" }, draftId)
      ).toBeNull();
    })
  );
});
