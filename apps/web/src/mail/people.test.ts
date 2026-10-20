import { describe, expect, test } from "bun:test";
import { shortNames } from "@/mail/people";

describe("shortNames", () => {
  test("uses first names unless two people share one", () => {
    expect(
      shortNames([
        "Sam Patel",
        "Lena Fischer",
        "Sam Okafor",
        "Sam Patel",
        "ops@acme.example",
      ])
    ).toEqual([
      "Sam Patel",
      "Lena",
      "Sam Okafor",
      "Sam Patel",
      "ops@acme.example",
    ]);
  });
});
