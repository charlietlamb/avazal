import { describe, expect, test } from "bun:test";
import { brandableDomain } from "../src/organizations/brand-profile";

describe("brandableDomain", () => {
  test("brands the workspace named after a work email's company", () => {
    expect(brandableDomain({ email: "sam@openai.com", name: "Openai" })).toBe(
      "openai.com"
    );
  });

  test("leaves renamed workspaces and personal emails alone", () => {
    expect(
      brandableDomain({ email: "sam@openai.com", name: "Side project" })
    ).toBeNull();
    expect(
      brandableDomain({ email: "sam@gmail.com", name: "Sam's workspace" })
    ).toBeNull();
  });
});
