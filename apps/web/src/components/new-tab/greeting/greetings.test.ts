import { describe, expect, test } from "bun:test";
import {
  fillGreeting,
  GREETINGS,
  greetingFor,
  pickGreeting,
} from "@/components/new-tab/greeting/greetings";

const RANDOMS = [0, 0.2, 0.5, 0.8, 0.999];
const NAMELESS = /^[^{},]+\?$/;

describe("pickGreeting", () => {
  test("picks every greeting across the random range", () => {
    const seen = new Set(
      Array.from({ length: 200 }, (_, i) => pickGreeting(null, i / 200))
    );
    expect(seen).toEqual(new Set(GREETINGS));
  });

  test("never repeats the previous greeting", () => {
    for (const previous of GREETINGS) {
      for (const random of RANDOMS) {
        expect(pickGreeting(previous, random)).not.toBe(previous);
      }
    }
  });
});

describe("greetingFor", () => {
  test("keeps one greeting per tab and changes it for the next tab", () => {
    const first = greetingFor("tab-a", () => 0);
    expect(greetingFor("tab-a", () => 0.9)).toBe(first);
    const second = greetingFor("tab-b", () => 0);
    expect(second).not.toBe(first);
    expect(greetingFor("tab-c", () => 0)).not.toBe(second);
  });
});

describe("fillGreeting", () => {
  test("ends with the first name", () => {
    expect(fillGreeting("Where we headed, {name}?", "Charlie")).toBe(
      "Where we headed, Charlie?"
    );
  });

  test("drops the name cleanly when it is unknown", () => {
    expect(fillGreeting("What do you need, {name}?", null)).toBe(
      "What do you need?"
    );
    for (const greeting of GREETINGS) {
      expect(fillGreeting(greeting, null)).toMatch(NAMELESS);
    }
  });
});
