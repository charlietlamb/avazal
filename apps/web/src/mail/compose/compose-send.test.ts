import { describe, expect, test } from "bun:test";
import { EMPTY_COMPOSE } from "@/mail/compose/compose-saver";
import {
  type ComposeValues,
  hasAddressProblem,
  NO_TYPED,
} from "@/mail/compose/compose-send";

const values = (typed: Partial<ComposeValues["typed"]>): ComposeValues => ({
  ...EMPTY_COMPOSE,
  typed: { ...NO_TYPED, ...typed },
});

describe("hasAddressProblem", () => {
  test("flags a typed address that cannot be sent to", () => {
    expect(hasAddressProblem(values({ to: "dana@acme" }))).toBe(true);
    expect(hasAddressProblem(values({ cc: "dana@" }))).toBe(true);
  });

  test("lets names, full addresses and empty fields through", () => {
    expect(hasAddressProblem(values({}))).toBe(false);
    expect(hasAddressProblem(values({ to: "dana" }))).toBe(false);
    expect(hasAddressProblem(values({ to: "dana@acme.co" }))).toBe(false);
  });
});
