import { expect, test } from "bun:test";
import { isAcknowledgement } from "./acknowledgement";

test("a reply made only of listed words, emoji and punctuation is an acknowledgement", () => {
  for (const text of ["ok cool thanks", "Thank you!", "+1 :tada:", "will do"]) {
    expect(isAcknowledgement(text)).toBe(true);
  }
});

test("any unlisted word, or no word at all, is not an acknowledgement", () => {
  for (const text of ["thanks, merged #42", "lgtm", ":thumbsup:", ""]) {
    expect(isAcknowledgement(text)).toBe(false);
  }
});
