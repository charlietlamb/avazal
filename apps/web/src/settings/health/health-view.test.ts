import { describe, expect, test } from "bun:test";
import type {
  DomainHealth,
  HealthItem,
  RampProgress,
} from "@avazal/schema/mail/sending/deliverability";
import {
  checkableDomains,
  checkedLabel,
  failedRechecks,
  groupItems,
  HEALTH_GROUPS,
  missingDkimDomains,
  openFixItem,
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
    expect(checkedLabel("12s")).toBe("Checked just now");
    expect(checkedLabel("5m")).toBe("Checked 5m ago");
    expect(checkedLabel("3h")).toBe("Checked 3h ago");
  });
});

const fix = { summary: "Add this record." };

describe("openFixItem", () => {
  test("opens the first check that needs action and has a fix", () => {
    expect(
      openFixItem(
        domain("fund.example", [
          { ...item("spf", "watch"), fix },
          item("dkim", "action"),
          { ...item("dmarc", "action"), fix },
          { ...item("bounce_rate", "action"), fix },
        ])
      )
    ).toBe("dmarc");
  });

  test("opens nothing when no check needs action", () => {
    expect(
      openFixItem(domain("fund.example", [{ ...item("spf", "watch"), fix }]))
    ).toBeUndefined();
  });
});

describe("checkableDomains", () => {
  test("skips domains Google manages", () => {
    expect(
      checkableDomains([
        { ...domain("gmail.com", []), state: "not_applicable" },
        domain("fund.example", []),
      ])
    ).toEqual(["fund.example"]);
  });
});

describe("failedRechecks", () => {
  test("names the domains whose check was rejected", () => {
    const fresh = domain("a.example", []);
    expect([
      ...failedRechecks(
        ["a.example", "b.example"],
        [
          { status: "fulfilled", value: fresh },
          { status: "rejected", reason: new Error("down") },
        ]
      ),
    ]).toEqual(["b.example"]);
  });

  test("is empty before any check", () => {
    expect(failedRechecks(undefined, undefined).size).toBe(0);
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
