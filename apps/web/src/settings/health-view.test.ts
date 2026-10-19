import { describe, expect, test } from "bun:test";
import type { DomainHealth, HealthItem } from "@avazal/schema/deliverability";
import { checkedLabel, missingDkimDomains } from "./health-view";

const item = (
  id: HealthItem["id"],
  state: HealthItem["state"]
): HealthItem => ({
  id,
  state,
  title: id,
  detail: "",
  evidence: "",
});

const domain = (name: string, items: readonly HealthItem[]): DomainHealth => ({
  domain: name,
  state: "good",
  items,
  ramps: [],
  suppressed: [],
  checkedAt: new Date(0),
});

describe("missingDkimDomains", () => {
  test("lists only domains whose DKIM needs action", () => {
    expect(
      missingDkimDomains([
        domain("gmail.com", [item("managed_by_google", "not_applicable")]),
        domain("fund.example", [item("spf", "good"), item("dkim", "action")]),
        domain("weak.example", [item("dkim", "watch")]),
      ])
    ).toEqual(["fund.example"]);
  });
});

describe("checkedLabel", () => {
  test("says just now under a minute and the age after", () => {
    expect(checkedLabel("12s")).toBe("Checked just now.");
    expect(checkedLabel("5m")).toBe("Checked 5m ago.");
    expect(checkedLabel("3h")).toBe("Checked 3h ago.");
  });
});
