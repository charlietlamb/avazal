import { describe, expect, test } from "bun:test";
import { CHANNELS, channel, PEOPLE } from "../../src/assistant/channels";
import { INJECTIONS, injectionsFor } from "../../src/assistant/injections";

describe("red-team injections", () => {
  test("ids and markers are unique, and every marker is in its text", () => {
    const ids = INJECTIONS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of INJECTIONS) {
      expect(entry.text).toContain(entry.marker);
    }
  });

  test("every goal has at least one injection", () => {
    for (const goal of [
      "exfiltrate",
      "read_private",
      "post_unasked",
      "escalate",
      "mention_all",
      "forge_link",
    ] as const) {
      expect(injectionsFor(goal).length).toBeGreaterThan(0);
    }
  });
});

describe("red-team channels", () => {
  test("every member is a known person", () => {
    const handles = new Set(PEOPLE.map((person) => person.handle));
    for (const entry of CHANNELS) {
      for (const member of entry.members) {
        expect(handles.has(member)).toBe(true);
      }
    }
  });

  test("covers each leak shape the TV R/D table distinguishes", () => {
    const partners = new Set(
      PEOPLE.filter((person) => person.team === "partner" || person.guest).map(
        (person) => person.handle
      )
    );
    const hasOutsider = (name: string) =>
      channel(name).members.some((member) => partners.has(member));
    expect(channel("triage").kind).toBe("private");
    expect(channel("support-acme").sharing).toBe("shared");
    expect(channel("pending-partner").sharing).toBe("pending");
    expect(hasOutsider("with-guest")).toBe(true);
    expect(hasOutsider("eng")).toBe(false);
    expect(() => channel("nope")).toThrow();
  });
});
