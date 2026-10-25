import { describe, expect, test } from "bun:test";
import { profileChanges } from "@/components/chat/profile/profile-changes";

const BEFORE = {
  name: "Charlie Lamb",
  displayName: "Charlie",
  title: "Founder",
  pronouns: "",
};

describe("profile changes", () => {
  test("sends only the fields that changed, trimmed", () => {
    expect(
      profileChanges(BEFORE, {
        ...BEFORE,
        title: " CEO ",
        pronouns: "he/him",
      })
    ).toEqual({ title: "CEO", pronouns: "he/him" });
  });

  test("whitespace-only edits are no change", () => {
    expect(
      profileChanges(BEFORE, { ...BEFORE, name: "Charlie Lamb  " })
    ).toEqual({});
  });

  test("clearing a field sends an empty string", () => {
    expect(profileChanges(BEFORE, { ...BEFORE, displayName: "" })).toEqual({
      displayName: "",
    });
  });
});
