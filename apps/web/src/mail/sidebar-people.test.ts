import { describe, expect, test } from "bun:test";
import type { ThreadRow } from "@avazal/schema/mail-ai";
import { groupPeople, personOf } from "@/mail/sidebar-people";

const row = (
  id: string,
  fromEmail: string,
  at: string,
  unread = false
): ThreadRow => ({
  id,
  accountId: "acc_1",
  subject: `Subject ${id}`,
  snippet: "",
  from: `${fromEmail.split("@")[0]} <${fromEmail}>`,
  fromEmail,
  unread,
  lastMessageAt: new Date(at),
  messageCount: 1,
  tab: "needs_reply",
  labels: [],
});

const THREADS = [
  row("t1", "maya@northwind.vc", "2026-10-21T09:58:00Z", true),
  row("t2", "daniel@acme.com", "2026-10-21T09:12:00Z", true),
  row("t3", "Maya@northwind.vc", "2026-10-21T08:40:00Z", true),
  row("t4", "priya@acme.com", "2026-10-20T07:58:00Z"),
  row("t5", "maya@northwind.vc", "2026-10-19T12:00:00Z"),
];

describe("groupPeople", () => {
  test("groups threads by sender address, newest person first", () => {
    const people = groupPeople(THREADS);
    expect(people.map((person) => person.email)).toEqual([
      "maya@northwind.vc",
      "daniel@acme.com",
      "priya@acme.com",
    ]);
  });

  test("orders each person's threads newest first and counts unread", () => {
    const [maya] = groupPeople(THREADS);
    expect(maya?.threads.map((thread) => thread.id)).toEqual([
      "t1",
      "t3",
      "t5",
    ]);
    expect(maya?.unread).toBe(2);
    expect(maya?.name).toBe("maya");
    expect(maya?.latestAt).toEqual(new Date("2026-10-21T09:58:00Z"));
  });

  test("caps the number of people", () => {
    expect(groupPeople(THREADS, 2)).toHaveLength(2);
  });

  test("returns nobody for no threads", () => {
    expect(groupPeople([])).toEqual([]);
  });
});

describe("personOf", () => {
  test("finds the person who owns a thread", () => {
    expect(personOf(groupPeople(THREADS), "t3")?.email).toBe(
      "maya@northwind.vc"
    );
  });

  test("finds nobody for no thread", () => {
    expect(personOf(groupPeople(THREADS), null)).toBeUndefined();
  });
});
