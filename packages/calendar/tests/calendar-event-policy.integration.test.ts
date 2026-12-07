import { expect } from "bun:test";
import { Access, AccessLive } from "@avazal/access/access";
import { NoGrantsLive } from "@avazal/access/grant-levels";
import { ObjectPolicies, type ObjectPolicy } from "@avazal/access/policy";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
  member,
} from "@avazal/db/schema";
import {
  seedMailAccount,
  seedMember,
  seedOrganization,
} from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type {
  Availability,
  EventKind,
  EventStatus,
  EventTime,
} from "@avazal/schema/calendar/calendar";
import type { CalendarEventId } from "@avazal/schema/refs/object-summary";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { calendarEventPolicy } from "../src/access/calendar-event-policy";
import {
  CalendarCalendars,
  CalendarEventsTable,
} from "../src/repositories/sealed-calendar";

const unused = {
  live: () => {
    throw new Error("unused policy");
  },
  native: () => ({}),
  organization: () => sql`null`,
} satisfies ObjectPolicy<"Contact">;

const PoliciesLive = Layer.effect(
  ObjectPolicies,
  Effect.map(calendarEventPolicy, (CalendarEvent) => ({
    CalendarEvent,
    Contact: unused,
    MailThread: unused,
    ChatConversation: unused,
  }))
);

const layer = AccessLive.pipe(
  Layer.provide(PoliciesLive),
  Layer.provide(NoGrantsLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const EPOCH = new Date(0);
const TIMED: EventTime["_tag"] = "Timed";
const KIND: EventKind = "default";
const BUSY: Availability = "busy";
const CONFIRMED: EventStatus = "confirmed";
type EventId = typeof CalendarEventId.Type;
const eventOf = (slug: string): EventId => `cevt_${slug}`;

const seedWorld = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const owner = yield* seedOrganization(slug);
    const peer = yield* seedMember(owner.organizationId, `${slug}_peer`);
    const accountId = `macc_${slug}`;
    const calendarId = `ccal_${slug}`;
    yield* seedMailAccount({
      id: accountId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      email: `${slug}@example.com`,
    });
    const calendars = yield* sealed.seal(CalendarCalendars, [
      {
        id: calendarId,
        organizationId: owner.organizationId,
        accountId,
        googleId: `${slug}@example.com`,
        summary: slug,
        timeZone: "UTC",
        updatedAt: EPOCH,
      },
    ]);
    yield* Effect.promise(() => db.insert(calendarCalendar).values(calendars));
    const events = yield* sealed.seal(CalendarEventsTable, [
      {
        id: eventOf(slug),
        organizationId: owner.organizationId,
        accountId,
        calendarId,
        googleId: slug,
        timeKind: TIMED,
        startsAt: EPOCH,
        endsAt: new Date(3_600_000),
        kind: KIND,
        availability: BUSY,
        status: CONFIRMED,
        title: "Standup",
        attendees: [],
        organizer: null,
        meetingLink: null,
        description: null,
      },
    ]);
    yield* Effect.promise(() => db.insert(calendarEvent).values(events));
    return { owner, peer, accountId, event: eventOf(slug) };
  });

const levelOf = (
  principal: Parameters<typeof Access.Service.level>[0],
  id: EventId
) =>
  Effect.flatMap(Access, (access) =>
    access.level(principal, { _tag: "CalendarEvent", id })
  );

it.layer(layer)("CalendarEvent policy", (it) => {
  it.effect("the owner of a live account manages the event", () =>
    Effect.gen(function* () {
      const { owner, peer, event } = yield* seedWorld("own");
      expect(yield* levelOf(owner, event)).toEqual(Option.some("manage"));
      expect(yield* levelOf(peer, event)).toEqual(Option.none());
    })
  );

  it.effect("a disconnected account hides its events", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const policy = yield* calendarEventPolicy;
      const { owner, accountId, event } = yield* seedWorld("gone");
      yield* Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ status: "Disconnected" })
          .where(eq(mailAccount.id, accountId))
      );
      expect(yield* levelOf(owner, event)).toEqual(Option.none());
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: calendarEvent.id })
          .from(calendarEvent)
          .where(
            and(eq(calendarEvent.id, event), policy.live(calendarEvent.id))
          )
      );
      expect(row).toBeUndefined();
    })
  );

  it.effect("a member who left loses native access", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, event } = yield* seedWorld("left");
      yield* seedMember(owner.organizationId, "left_heir", "owner");
      yield* Effect.promise(() =>
        db.delete(member).where(eq(member.id, owner.memberId))
      );
      expect(yield* levelOf(owner, event)).toEqual(Option.none());
    })
  );

  it.effect("the same user acting in another organization gets nothing", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, event } = yield* seedWorld("home");
      const away = yield* seedOrganization("away");
      yield* Effect.promise(() =>
        db.insert(member).values({
          id: "member_home_away",
          organizationId: away.organizationId,
          userId: owner.userId,
          role: "member",
          createdAt: EPOCH,
        })
      );
      const elsewhere = { ...owner, organizationId: away.organizationId };
      expect(yield* levelOf(elsewhere, event)).toEqual(Option.none());
    })
  );

  it.effect("filters an outer select over calendar events", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const access = yield* Access;
      const mine = yield* seedWorld("outer_mine");
      const theirs = yield* seedWorld("outer_theirs");
      const rows = yield* Effect.promise(() =>
        db
          .select({ id: calendarEvent.id })
          .from(calendarEvent)
          .where(
            and(
              inArray(calendarEvent.id, [mine.event, theirs.event]),
              access.where(mine.owner, "CalendarEvent", calendarEvent.id)
            )
          )
      );
      expect(rows.map(({ id }) => id)).toEqual([mine.event]);
    })
  );

  it.effect("reads each event's organization inside an outer select", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const policy = yield* calendarEventPolicy;
      const mine = yield* seedWorld("org_mine");
      const theirs = yield* seedWorld("org_theirs");
      const rows = yield* Effect.promise(() =>
        db
          .select({
            id: calendarEvent.id,
            organizationId: policy.organization(calendarEvent.id),
          })
          .from(calendarEvent)
          .where(inArray(calendarEvent.id, [mine.event, theirs.event]))
          .orderBy(calendarEvent.id)
      );
      expect(rows).toEqual([
        { id: mine.event, organizationId: mine.owner.organizationId },
        { id: theirs.event, organizationId: theirs.owner.organizationId },
      ]);
      const [missing] = yield* Effect.promise(() =>
        db.execute<{ organizationId: string | null }>(
          sql`select ${policy.organization(sql`${eventOf("missing")}`)} as "organizationId"`
        )
      ).pipe(Effect.map(({ rows: found }) => found));
      expect(missing?.organizationId).toBeNull();
    })
  );
});
