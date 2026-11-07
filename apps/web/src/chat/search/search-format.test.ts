import { describe, expect, test } from "bun:test";
import { providerNote } from "@/chat/search/search-format";

describe("providerNote", () => {
  test("names the provider for each search state", () => {
    expect(providerNote("unused", "Slack")).toBe(
      "Recent messages come from Avazal first. Older ones are fetched from Slack when Avazal runs out of matches."
    );
    expect(providerNote("searched", "Slack")).toBe(
      "Recent messages come from Avazal first. Older ones were fetched from Slack."
    );
    expect(providerNote("unavailable", null)).toBe(
      "Only messages saved in Avazal are shown. Searching your workspace isn't available."
    );
    expect(providerNote("busy", "Slack")).toBe(
      "Recent messages come from Avazal first. Slack is busy, so older ones may be missing. Try again in a minute."
    );
  });
});
