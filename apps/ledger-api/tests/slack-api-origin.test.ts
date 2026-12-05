import { expect, test } from "bun:test";
import { Either } from "effect";
import { parseApiOrigin } from "../slack/api-origin";

const outcome = (input: string) => {
  const parsed = parseApiOrigin(input);
  return Either.isRight(parsed) ? parsed.right.href : parsed.left;
};

test("the manifest origin must be a bare https origin", () => {
  expect(outcome("https://ledger.example.com")).toBe(
    "https://ledger.example.com/"
  );
  expect(outcome("https://ledger.example.com/")).toBe(
    "https://ledger.example.com/"
  );
  expect(outcome("http://ledger.example.com")).toContain("https");
  expect(outcome("https://ledger.example.com/api")).toContain("no path");
  expect(outcome("https://ledger.example.com?x=1")).toContain("no path");
  expect(outcome("https://ledger.example.com/#top")).toContain("no path");
  expect(outcome("ledger.example.com")).toContain("absolute https URL");
});
