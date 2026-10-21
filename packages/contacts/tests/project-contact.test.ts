import { expect, test } from "bun:test";
import type { Interaction } from "@avazal/schema/contacts";
import {
  companyFromDomain,
  projectContact,
} from "../src/domain/project-contact";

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
    firstSeenAt: hoursAgo(100),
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
  }).toEqual({ work: "Northwind Capital", uk: "Acme", free: null });
});
