import { describe, expect, test } from "bun:test";
import { accountOf, grantsAccess } from "../src/services/autumn-billing";

const feature = (usage: number, unlimited: boolean, included = 0) => ({
  unlimited,
  usage,
  included_usage: included,
});

describe("accountOf", () => {
  test("reads the active plan, counts unlimited features from event totals and limited ones from their balance", () => {
    expect(
      accountOf(
        {
          products: [
            { id: "old", name: "Old", status: "expired" },
            { id: "early_access", name: "Early access", status: "active" },
          ],
          features: {
            emails: feature(0, true),
            classifications: feature(40, false, 100),
            drafts: feature(0, true),
          },
        },
        { total: { emails: { sum: 12 }, drafts: { sum: 3 } } }
      )
    ).toEqual({
      plan: { id: "early_access", name: "Early access" },
      usage: [
        { feature: "emails", used: 12, limit: null },
        { feature: "classifications", used: 40, limit: 100 },
        { feature: "drafts", used: 3, limit: null },
      ],
    });
  });

  test("shows no plan and zero usage for a customer Autumn knows nothing about yet", () => {
    expect(accountOf({ products: [], features: {} }, { total: {} })).toEqual({
      plan: null,
      usage: [
        { feature: "emails", used: 0, limit: null },
        { feature: "classifications", used: 0, limit: null },
        { feature: "drafts", used: 0, limit: null },
      ],
    });
  });
});

describe("grantsAccess", () => {
  const customer = (...statuses: string[]) => ({
    products: statuses.map((status, index) => ({
      id: `plan_${index}`,
      name: `Plan ${index}`,
      status,
    })),
    features: {},
  });

  test("lets a workspace in once any plan is active or trialing", () => {
    expect(grantsAccess(customer("active"))).toBe(true);
    expect(grantsAccess(customer("expired", "trialing"))).toBe(true);
  });

  test("lets a workspace in with a balance granted outside any plan", () => {
    expect(
      grantsAccess({ products: [], features: { emails: feature(0, true) } })
    ).toBe(true);
  });

  test("keeps a workspace on the waitlist with no plan or only lapsed plans", () => {
    expect(grantsAccess(customer())).toBe(false);
    expect(grantsAccess(customer("expired", "scheduled"))).toBe(false);
  });
});
