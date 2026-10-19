import { describe, expect, test } from "bun:test";
import {
  daysOf,
  METRICS,
  type PostmasterRecord,
  postmasterItem,
  postmasterSetup,
  statsDates,
} from "../src/domain/postmaster";

const context = {
  capable: true,
  domain: "fund.example",
  email: "maya@fund.example",
};

const verified = (
  days: PostmasterRecord["days"],
  compliance?: PostmasterRecord["compliance"]
): PostmasterRecord => ({
  status: "verified",
  accountId: "macc_maya",
  days,
  ...(compliance ? { compliance } : {}),
});

describe("statsDates", () => {
  test("the seven whole days before today, oldest first", () => {
    expect(statsDates(new Date("2026-10-19T08:00:00Z"))).toEqual([
      "2026-10-12",
      "2026-10-13",
      "2026-10-14",
      "2026-10-15",
      "2026-10-16",
      "2026-10-17",
      "2026-10-18",
    ]);
  });
});

describe("METRICS", () => {
  test("asks for spam rate, three auth rates and ten error reasons", () => {
    expect(METRICS.map((metric) => metric.name)).toEqual([
      "spam_rate",
      "auth_spf",
      "auth_dkim",
      "auth_dmarc",
      "reject_bad_attachment",
      "reject_bad_or_missing_ptr_record",
      "reject_ip_in_rbls",
      "reject_low_domain_reputation",
      "reject_low_ip_reputation",
      "reject_spammy_content",
      "reject_stamp_policy_error",
      "reject_other",
      "temp_fail_anomalous_traffic_pattern",
      "temp_fail_other",
    ]);
    expect(METRICS[1]?.filter).toBe('auth_type = "spf"');
    expect(METRICS[8]?.filter).toBe(
      'error_type = "reject" AND error_reason = "low_ip_reputation"'
    );
  });
});

describe("daysOf", () => {
  test("groups stats by day and keeps only non-zero error counts", () => {
    expect(
      daysOf([
        { date: "2026-10-18", metric: "spam_rate", value: 0.002 },
        { date: "2026-10-17", metric: "auth_dkim", value: 1 },
        { date: "2026-10-18", metric: "reject_other", value: 0 },
        { date: "2026-10-18", metric: "temp_fail_other", value: 4 },
      ])
    ).toEqual([
      { date: "2026-10-17", dkim: 1, deliveryErrors: {} },
      {
        date: "2026-10-18",
        spamRate: 0.002,
        deliveryErrors: { temp_fail_other: 4 },
      },
    ]);
  });
});

describe("postmasterItem", () => {
  const cases: [string, Parameters<typeof postmasterItem>[0], unknown][] = [
    [
      "no permission",
      { ...context, capable: false, record: null },
      { state: "not_applicable" },
    ],
    [
      "not registered",
      { ...context, record: null },
      {
        state: "not_enough_data",
        detail: "Add this domain to Postmaster Tools to start collecting data.",
      },
    ],
    [
      "verifying shows the TXT record",
      {
        ...context,
        record: {
          status: "verifying",
          accountId: "macc_maya",
          token: "google-site-verification=abc",
          days: [],
        },
      },
      {
        state: "not_enough_data",
        fix: {
          summary:
            "Add this TXT record at your DNS provider. Avazal checks again while this page is open.",
          record: {
            type: "TXT",
            host: "fund.example",
            value: "google-site-verification=abc",
          },
        },
      },
    ],
    [
      "owned by another Google account",
      {
        ...context,
        record: { status: "forbidden", accountId: "macc_maya", days: [] },
      },
      {
        state: "not_applicable",
        fix: {
          summary:
            "Ask your admin to add you in Postmaster Tools: open postmaster.google.com, choose fund.example, open Manage users, add maya@fund.example, then check again.",
        },
      },
    ],
    [
      "verified with no data is never good",
      { ...context, record: verified([]) },
      { state: "not_enough_data", evidence: "" },
    ],
    [
      "days without a spam rate are not enough data",
      {
        ...context,
        record: verified([{ date: "2026-10-18", spf: 1, deliveryErrors: {} }]),
      },
      { state: "not_enough_data" },
    ],
    [
      "under 0.1% is good",
      {
        ...context,
        record: verified([
          { date: "2026-10-18", spamRate: 0.0009, deliveryErrors: {} },
        ]),
      },
      {
        state: "good",
        detail:
          "Spam rate 0.09% over the last day. Google asks senders to stay under 0.1% and never reach 0.3%.",
        evidence: "spam rate 0.09% · delivery errors 0",
      },
    ],
    [
      "0.1% to 0.3% is watch",
      {
        ...context,
        record: verified([
          { date: "2026-10-17", spamRate: 0.001, deliveryErrors: {} },
          { date: "2026-10-18", spamRate: 0.002, deliveryErrors: {} },
        ]),
      },
      { state: "watch", evidence: "spam rate 0.15% · delivery errors 0" },
    ],
    [
      "0.3% and above is action",
      {
        ...context,
        record: verified([
          { date: "2026-10-18", spamRate: 0.003, deliveryErrors: {} },
        ]),
      },
      { state: "action" },
    ],
    [
      "a good spam rate that needs compliance work is watch",
      {
        ...context,
        record: verified(
          [{ date: "2026-10-18", spamRate: 0, deliveryErrors: {} }],
          { state: "needs_work", reason: "SENDER_NOT_COMPLIANT" }
        ),
      },
      {
        state: "watch",
        evidence:
          "spam rate 0% · delivery errors 0 · compliance: needs work (SENDER_NOT_COMPLIANT)",
      },
    ],
  ];
  for (const [name, input, expected] of cases) {
    test(name, () => {
      expect(postmasterItem(input)).toMatchObject(expected as object);
    });
  }
});

describe("postmasterSetup", () => {
  test("names the next step for each stage", () => {
    const at = (record: PostmasterRecord | null, capable = true) =>
      postmasterSetup({ ...context, capable, record, accountId: "macc_maya" })
        ._tag;
    expect([
      at(null, false),
      at(null),
      at({ status: "verifying", accountId: "macc_maya", token: "t", days: [] }),
      at({ status: "forbidden", accountId: "macc_maya", days: [] }, false),
      at(verified([])),
    ]).toEqual([
      "NeedsPermission",
      "NotRegistered",
      "Verifying",
      "Forbidden",
      "Verified",
    ]);
  });
});
