import { describe, expect, test } from "bun:test";
import type { Hold } from "@avazal/schema/calendar/holds";
import { allHeld, anyHeld, holdStates } from "@/mail/drafts/draft-holds";

const hold = (label: string, state: Hold["state"]): Hold => ({
  id: `hold_${label}`,
  start: new Date("2026-04-16T14:00:00Z"),
  end: new Date("2026-04-16T14:30:00Z"),
  label,
  state,
  expiresAt: new Date("2026-04-19T14:00:00Z"),
});

describe("draft holds", () => {
  test("each offered label reads its hold state", () => {
    const states = holdStates([
      hold("Thu 2pm", "Held"),
      hold("Fri 3pm", "Released"),
    ]);
    expect(states.get("Thu 2pm")).toBe("Held");
    expect(states.get("Fri 3pm")).toBe("Released");
    expect(states.get("Mon 9am")).toBeUndefined();
  });

  test("only live holds count as held", () => {
    expect(
      anyHeld([hold("Thu 2pm", "Released"), hold("Fri 3pm", "Expired")])
    ).toBe(false);
    expect(
      anyHeld([hold("Thu 2pm", "Released"), hold("Fri 3pm", "Held")])
    ).toBe(true);
    expect(anyHeld([])).toBe(false);
  });

  test("a draft reads as held only once every hold is Held", () => {
    expect(
      allHeld([hold("Thu 2pm", "Held"), hold("Fri 3pm", "Requested")])
    ).toBe(false);
    expect(allHeld([hold("Thu 2pm", "Held"), hold("Fri 3pm", "Held")])).toBe(
      true
    );
    expect(allHeld([])).toBe(false);
  });
});
