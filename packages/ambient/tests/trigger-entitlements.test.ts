import { describe, expect, test } from "bun:test";
import {
  type BillingCustomer,
  billingOff,
} from "@avazal/billing/ports/billing";
import { Effect } from "effect";
import { entitledTriggerOwners } from "../src/services/trigger-entitlements";

const check = (
  organizationId: string,
  owners: readonly string[],
  allowed: (customer: BillingCustomer) => boolean
) => {
  const calls: BillingCustomer[] = [];
  const billing = {
    ...billingOff("tests"),
    entitled: (customer: BillingCustomer) =>
      Effect.sync(() => {
        calls.push(customer);
        return allowed(customer);
      }),
  };
  return entitledTriggerOwners(billing, organizationId, owners).pipe(
    Effect.map((entitled) => ({ entitled: [...entitled], calls }))
  );
};

describe("trigger owner entitlements", () => {
  test("an organization grant allows every owner without entity checks", async () => {
    const result = await Effect.runPromise(
      check("org_a", ["alice", "bob", "alice"], () => true)
    );
    expect(result).toEqual({
      entitled: ["alice", "bob"],
      calls: [{ id: "org_a" }],
    });
  });

  test("a user grant allows only that owner and deduplicates checks", async () => {
    const result = await Effect.runPromise(
      check(
        "org_a",
        ["alice", "bob", "alice"],
        ({ entityId }) => entityId === "alice"
      )
    );
    expect(result).toEqual({
      entitled: ["alice"],
      calls: [
        { id: "org_a" },
        { id: "org_a", entityId: "alice" },
        { id: "org_a", entityId: "bob" },
      ],
    });
  });

  test("a user grant in another organization does not leak", async () => {
    const result = await Effect.runPromise(
      check(
        "org_b",
        ["alice"],
        ({ id, entityId }) => id === "org_a" && entityId === "alice"
      )
    );
    expect(result.entitled).toEqual([]);
    expect(result.calls).toEqual([
      { id: "org_b" },
      { id: "org_b", entityId: "alice" },
    ]);
  });

  test("no owners means no billing requests", async () => {
    expect(await Effect.runPromise(check("org_a", [], () => true))).toEqual({
      entitled: [],
      calls: [],
    });
  });
});
