import { describe, expect, test } from "bun:test";
import { joinableDomain } from "../src/organizations/email-domain";

describe("joinableDomain", () => {
  test("returns the work domain of a work email", () => {
    expect(joinableDomain("maya@Northwind.vc")).toBe("northwind.vc");
  });

  test("returns null for free providers and malformed emails", () => {
    expect(joinableDomain("maya@gmail.com")).toBeNull();
    expect(joinableDomain("maya@ICLOUD.com")).toBeNull();
    expect(joinableDomain("maya")).toBeNull();
  });
});
