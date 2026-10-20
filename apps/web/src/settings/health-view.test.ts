import { describe, expect, test } from "bun:test";
import type {
  DomainHealth,
  HealthItem,
  RampProgress,
} from "@avazal/schema/deliverability";
import {
  checkedLabel,
  groupItems,
  HEALTH_GROUPS,
  missingDkimDomains,
  rampShare,
  rampSummary,
} from "./health-view";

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
  warmUp: true,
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

describe("groupItems", () => {
  test("splits checks into Authentication and Delivery, leaving Postmaster out", () => {
    const health = domain("fund.example", [
      item("spf", "good"),
      item("dkim", "action"),
      item("dmarc", "watch"),
      item("bounce_rate", "not_enough_data"),
      item("policy_rejections", "good"),
      item("postmaster", "not_applicable"),
    ]);
    expect(
      HEALTH_GROUPS.map((group) => [
        group.title,
        groupItems(health, group).map(({ id }) => id),
      ])
    ).toEqual([
      ["Authentication", ["spf", "dkim", "dmarc"]],
      ["Delivery", ["bounce_rate", "policy_rejections"]],
    ]);
  });
});

const ramp = (overrides: Partial<RampProgress> = {}): RampProgress => ({
  mailbox: "charlie@fund.example",
  week: 3,
  weeks: 6,
  sentToday: 38,
  limitToday: 50,
  held: false,
  nextIncrease: { on: new Date("2026-10-26T09:00:00Z"), perDay: 65 },
  endsOn: new Date("2026-11-16T09:00:00Z"),
  ...overrides,
});

const WEDNESDAY = new Date("2026-10-21T10:00:00Z");

describe("rampSummary", () => {
  test("names the week and the next rise by weekday when it is this week", () => {
    expect(rampSummary(ramp(), WEDNESDAY, "UTC")).toBe(
      "Week 3 of 6. Rises to 65 a day on Monday."
    );
  });

  test("says the limit is held after a bounce, with the later rise by date", () => {
    expect(
      rampSummary(
        ramp({
          held: true,
          limitToday: 29,
          nextIncrease: { on: new Date("2026-11-03T09:00:00Z"), perDay: 35 },
        }),
        WEDNESDAY,
        "UTC"
      )
    ).toBe(
      "Week 3 of 6. Held at 29 a day after a recent bounce. Rises to 35 a day on 3 Nov."
    );
  });

  test("in the last week says when the warm-up ends", () => {
    const { nextIncrease: _, ...last } = ramp({
      week: 6,
      endsOn: new Date("2026-10-26T09:00:00Z"),
    });
    expect(rampSummary(last, WEDNESDAY, "UTC")).toBe(
      "Week 6 of 6. Warm-up ends on Monday."
    );
  });
});

describe("rampShare", () => {
  test("is today's sends over today's limit, capped at full", () => {
    expect(rampShare(ramp())).toBe(0.76);
    expect(rampShare(ramp({ sentToday: 60 }))).toBe(1);
    expect(rampShare(ramp({ limitToday: 0, sentToday: 0 }))).toBe(0);
  });
});
