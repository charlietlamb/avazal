import { describe, expect, test } from "bun:test";
import { Draft } from "@avazal/schema/mail/ai";
import { withOfferedTimes } from "../../src/domain/scheduling/offered-times";

const LABELS = [
  "Tue 27 Oct 3pm GMT / 11am EDT",
  "Thu 29 Oct 10am GMT / 6am EDT",
];

describe("withOfferedTimes", () => {
  test("writes the exact offered labels where the model put {{times}}", () => {
    const draft = Draft.make({
      body: "Happy to. Would one of these work?\n\n{{times}}\n\nOlive",
      gaps: [],
    });
    expect(withOfferedTimes(draft, LABELS).body).toBe(
      "Happy to. Would one of these work?\n\n- Tue 27 Oct 3pm GMT / 11am EDT\n- Thu 29 Oct 10am GMT / 6am EDT\n\nOlive"
    );
  });

  test("leaves a draft without the token alone", () => {
    const draft = Draft.make({ body: "Thanks!\n\nOlive", gaps: [] });
    expect(withOfferedTimes(draft, LABELS)).toBe(draft);
  });
});
