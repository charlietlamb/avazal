import { describe, expect, test } from "bun:test";
import { addressProblem } from "@/mail/compose/recipients/address-problem";

describe("addressProblem", () => {
  test.each<[string, string, string | null]>([
    ["a name without an @", "maya", null],
    ["an empty field", "  ", null],
    ["a full address", "maya@northbeam.vc", null],
    ["an address with a display name", "Maya <maya@northbeam.vc>", null],
    ["a missing ending", "dana@acme", "Missing the ending, like .co"],
    [
      "a dot with nothing after it",
      "dana@acme.",
      "Missing the ending, like .co",
    ],
    ["nothing after the @", "dana@", "Missing the part after the @"],
    ["nothing before the @", "@acme.co", "Missing the name before the @"],
    ["a second @", "dana@@acme.co", "That doesn't look like an email address"],
  ])("%s", (_, text, problem) => {
    expect(addressProblem(text)).toBe(problem);
  });
});
