import { expect, test } from "bun:test";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import type { Interaction } from "@avazal/schema/contacts/contacts";
import {
  type Meeting,
  meetingInteractions,
} from "../../src/domain/interaction";
import {
  companyFromDomain,
  projectContact,
} from "../../src/domain/project-contact";

const NOW = new Date("2026-10-21T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const address = "maya@fund.example";
const sent = (id: string, hours: number, threadId = "t1"): Interaction => ({
  _tag: "EmailSent",
  at: hoursAgo(hours),
  address,
  sourceId: id,
  threadId,
});
const received = (id: string, hours: number, threadId = "t1"): Interaction => ({
  _tag: "EmailReceived",
  at: hoursAgo(hours),
  address,
  sourceId: id,
  threadId,
});
const replied = (
  id: string,
  hours: number,
  latencyMinutes: number
): Interaction => ({
  _tag: "Replied",
  at: hoursAgo(hours),
  address,
  sourceId: id,
  threadId: "t1",
  latencyMinutes,
});

test("a contact's derived fields fold from its interactions", () => {
  expect(
    projectContact(
      [
        sent("m1", 100),
        received("m2", 90),
        replied("m2", 90, 60),
        sent("m3", 50, "t2"),
        received("m4", 40, "t2"),
        replied("m4", 40, 120),
        received("m5", 10, "t3"),
        replied("m5", 10, 180),
      ],
      NOW
    )
  ).toEqual({
    lastEmailedAt: hoursAgo(10),
    lastMetAt: null,
    nextMeetingAt: null,
    threadCount: 3,
    typicalReplyHours: 2,
    strength: "good",
  });
});

test("meetings split into last met and next meeting around now", () => {
  const met = (id: string, hours: number): Interaction => ({
    _tag: "Met",
    at: hoursAgo(hours),
    address,
    sourceId: id,
  });
  expect(
    projectContact(
      [met("e1", 300), met("e2", 30), met("e3", -20), met("e4", -90)],
      NOW
    )
  ).toMatchObject({
    lastMetAt: hoursAgo(30),
    nextMeetingAt: hoursAgo(-20),
    lastEmailedAt: null,
  });
});

test("company comes from a work domain, never a free mail one", () => {
  expect({
    work: companyFromDomain("maya@mail.northwind-capital.com"),
    uk: companyFromDomain("tom@acme.co.uk"),
    free: companyFromDomain("friend@gmail.com"),
    freeFamily: companyFromDomain("friend@gmx.de"),
    freeRegional: companyFromDomain("friend@yahoo.co.uk"),
  }).toEqual({
    work: "Northwind Capital",
    uk: "Acme",
    free: null,
    freeFamily: null,
    freeRegional: null,
  });
});

const OWNER = "olive@acme.test";
const attendee = (
  email: string,
  responseStatus: Attendee["responseStatus"] = "accepted",
  self = false
): Attendee => ({ email, name: null, responseStatus, self, organizer: false });
const meeting = (
  id: string,
  hours: number,
  attendees: readonly Attendee[],
  overrides: Partial<Meeting> = {}
): Meeting => ({
  id,
  at: hoursAgo(hours),
  private: false,
  organizer: OWNER,
  attendees: [attendee(OWNER, "accepted", true), ...attendees],
  ...overrides,
});
const metFacts = (meetings: readonly Meeting[]) =>
  projectContact(
    meetingInteractions(meetings, [OWNER])
      .map((entry) => entry.interaction)
      .filter((interaction) => interaction.address === address),
    NOW
  );

test("last met is the latest past accepted meeting and next meeting the earliest future one", () => {
  const facts = metFacts([
    meeting("e1", 200, [attendee(address)]),
    meeting("e2", 48, [attendee(address)]),
    meeting("e3", -24, [attendee(address)]),
    meeting("e4", -72, [attendee(address)]),
  ]);
  expect(facts.lastMetAt).toEqual(hoursAgo(48));
  expect(facts.nextMeetingAt).toEqual(hoursAgo(-24));
  expect(facts.lastEmailedAt).toBeNull();
});

test("private, declined, room and large meetings add nothing", () => {
  const crowd = Array.from({ length: 20 }, (_, index) =>
    attendee(`person${index}@fund.example`)
  );
  expect(
    meetingInteractions(
      [
        meeting("private", 10, [attendee(address)], { private: true }),
        meeting("declined", 10, [attendee(address)], {
          attendees: [attendee(OWNER, "declined", true), attendee(address)],
        }),
        meeting("they-declined", 10, [attendee(address, "declined")]),
        meeting("large", 10, [attendee(address), ...crowd]),
        meeting("room", 10, [
          attendee("c_1889abc@resource.calendar.google.com"),
        ]),
      ],
      [OWNER]
    )
  ).toEqual([]);
});

test("an event the owner organised counts without a self attendee row", () => {
  expect(
    meetingInteractions(
      [
        meeting("e1", 5, [attendee(address)], {
          attendees: [attendee(address)],
        }),
      ],
      [OWNER]
    ).map((entry) => entry.interaction)
  ).toEqual([{ _tag: "Met", at: hoursAgo(5), address, sourceId: "e1" }]);
});
