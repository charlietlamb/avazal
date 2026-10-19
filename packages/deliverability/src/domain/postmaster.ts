import type {
  HealthItem,
  HealthState,
  PostmasterSetup,
} from "@avazal/schema/deliverability";
import { Schema } from "effect";

export const STATS_DAYS = 7;
const DAY_MS = 86_400_000;
const GOOD_SPAM_RATE = 0.001;
const WATCH_SPAM_RATE = 0.003;
const TRAILING_ZEROS = /\.?0+$/;

const REJECT_REASONS = [
  "bad_attachment",
  "bad_or_missing_ptr_record",
  "ip_in_rbls",
  "low_domain_reputation",
  "low_ip_reputation",
  "spammy_content",
  "stamp_policy_error",
  "other",
] as const;
const TEMP_FAIL_REASONS = ["anomalous_traffic_pattern", "other"] as const;
const AUTH_TYPES = ["spf", "dkim", "dmarc"] as const;
type AuthType = (typeof AUTH_TYPES)[number];

export interface MetricDefinition {
  readonly baseMetric: { readonly standardMetric: string };
  readonly filter?: string;
  readonly name: string;
}

const errorMetric = (type: string, reason: string): MetricDefinition => ({
  name: `${type}_${reason}`,
  baseMetric: { standardMetric: "DELIVERY_ERROR_COUNT" },
  filter: `error_type = "${type}" AND error_reason = "${reason}"`,
});

export const METRICS: readonly MetricDefinition[] = [
  { name: "spam_rate", baseMetric: { standardMetric: "SPAM_RATE" } },
  ...AUTH_TYPES.map((type) => ({
    name: `auth_${type}`,
    baseMetric: { standardMetric: "AUTH_SUCCESS_RATE" },
    filter: `auth_type = "${type}"`,
  })),
  ...REJECT_REASONS.map((reason) => errorMetric("reject", reason)),
  ...TEMP_FAIL_REASONS.map((reason) => errorMetric("temp_fail", reason)),
];

export const PostmasterDay = Schema.Struct({
  date: Schema.String,
  spamRate: Schema.optional(Schema.Number),
  spf: Schema.optional(Schema.Number),
  dkim: Schema.optional(Schema.Number),
  dmarc: Schema.optional(Schema.Number),
  deliveryErrors: Schema.Record({ key: Schema.String, value: Schema.Number }),
});
export type PostmasterDay = typeof PostmasterDay.Type;

export const Compliance = Schema.Struct({
  state: Schema.Literal("compliant", "needs_work"),
  reason: Schema.optional(Schema.String),
});
export type Compliance = typeof Compliance.Type;

export const PostmasterRecord = Schema.Struct({
  status: Schema.Literal("verifying", "verified", "forbidden"),
  accountId: Schema.String,
  token: Schema.optional(Schema.String),
  days: Schema.Array(PostmasterDay),
  compliance: Schema.optional(Compliance),
  pulledAt: Schema.optional(Schema.Date),
});
export type PostmasterRecord = typeof PostmasterRecord.Type;

export interface PostmasterStat {
  readonly date: string;
  readonly metric: string;
  readonly value: number;
}

export const isoDate = (at: Date) => at.toISOString().slice(0, 10);

export const statsDates = (now: Date): readonly string[] =>
  Array.from({ length: STATS_DAYS }, (_, index) =>
    isoDate(new Date(now.getTime() - (index + 1) * DAY_MS))
  ).toReversed();

const AUTH_FIELDS: Record<`auth_${AuthType}`, AuthType> = {
  auth_spf: "spf",
  auth_dkim: "dkim",
  auth_dmarc: "dmarc",
};

const withStat = (day: PostmasterDay, stat: PostmasterStat): PostmasterDay => {
  if (stat.metric === "spam_rate") {
    return { ...day, spamRate: stat.value };
  }
  if (stat.metric in AUTH_FIELDS) {
    return {
      ...day,
      [AUTH_FIELDS[stat.metric as keyof typeof AUTH_FIELDS]]: stat.value,
    };
  }
  return stat.value > 0
    ? {
        ...day,
        deliveryErrors: { ...day.deliveryErrors, [stat.metric]: stat.value },
      }
    : day;
};

export const daysOf = (
  stats: readonly PostmasterStat[]
): readonly PostmasterDay[] => {
  const byDate = new Map<string, PostmasterDay>();
  for (const stat of stats) {
    const day = byDate.get(stat.date) ?? {
      date: stat.date,
      deliveryErrors: {},
    };
    byDate.set(stat.date, withStat(day, stat));
  }
  return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date));
};

const average = (values: readonly number[]) =>
  values.length === 0
    ? undefined
    : values.reduce((total, value) => total + value, 0) / values.length;

const percent = (value: number) =>
  `${(value * 100).toFixed(value < 0.01 ? 2 : 1).replace(TRAILING_ZEROS, "")}%`;

const defined = (values: readonly (number | undefined)[]) =>
  values.filter((value) => value !== undefined);

const spamState = (rate: number): HealthState => {
  if (rate < GOOD_SPAM_RATE) {
    return "good";
  }
  return rate < WATCH_SPAM_RATE ? "watch" : "action";
};

const errorTotals = (days: readonly PostmasterDay[]) => {
  const totals = new Map<string, number>();
  for (const day of days) {
    for (const [reason, count] of Object.entries(day.deliveryErrors)) {
      totals.set(reason, (totals.get(reason) ?? 0) + count);
    }
  }
  return [...totals.entries()].toSorted((a, b) => b[1] - a[1]);
};

const errorsLine = (days: readonly PostmasterDay[]) => {
  const totals = errorTotals(days);
  const count = totals.reduce((sum, [, value]) => sum + value, 0);
  return count === 0
    ? "delivery errors 0"
    : `delivery errors ${count} (${totals.map(([reason, value]) => `${reason} ${value}`).join(", ")})`;
};

const complianceLine = (compliance: Compliance | undefined) => {
  if (compliance === undefined) {
    return [];
  }
  return compliance.state === "compliant"
    ? ["compliance: compliant"]
    : [
        `compliance: needs work${compliance.reason ? ` (${compliance.reason})` : ""}`,
      ];
};

const BASE = { id: "postmaster", title: "Google Postmaster" } as const;

const dataItem = (
  days: readonly PostmasterDay[],
  compliance: Compliance | undefined
): HealthItem => {
  const spam = average(defined(days.map((day) => day.spamRate)));
  if (spam === undefined) {
    return {
      ...BASE,
      state: "not_enough_data",
      detail:
        "Gmail hasn't reported data for this domain yet. Postmaster shows data once you send enough mail to Gmail users each day.",
      evidence: "",
    };
  }
  const auth = AUTH_TYPES.flatMap((type) => {
    const rate = average(defined(days.map((day) => day[type])));
    return rate === undefined ? [] : [`${type.toUpperCase()} ${percent(rate)}`];
  });
  const spamRated = spamState(spam);
  const state =
    compliance?.state === "needs_work" && spamRated === "good"
      ? "watch"
      : spamRated;
  return {
    ...BASE,
    state,
    detail: `Spam rate ${percent(spam)} over the last ${days.length === 1 ? "day" : `${days.length} days`}. Google asks senders to stay under 0.1% and never reach 0.3%.`,
    evidence: [
      `spam rate ${percent(spam)}`,
      ...auth,
      errorsLine(days),
      ...complianceLine(compliance),
    ].join(" · "),
  };
};

export interface PostmasterContext {
  readonly capable: boolean;
  readonly domain: string;
  readonly email: string;
  readonly record: PostmasterRecord | null;
}

export const postmasterItem = ({
  capable,
  domain,
  email,
  record,
}: PostmasterContext): HealthItem => {
  if (record?.status === "forbidden") {
    return {
      ...BASE,
      state: "not_applicable",
      detail: "Another Google account owns this domain in Postmaster Tools.",
      evidence: "",
      fix: {
        summary: `Ask your admin to add you in Postmaster Tools: open postmaster.google.com, choose ${domain}, open Manage users, add ${email}, then check again.`,
      },
    };
  }
  if (!capable) {
    return {
      ...BASE,
      state: "not_applicable",
      detail:
        "Give Avazal read access to Postmaster Tools to see Gmail's spam rate and delivery errors for this domain.",
      evidence: "",
    };
  }
  if (record === null) {
    return {
      ...BASE,
      state: "not_enough_data",
      detail: "Add this domain to Postmaster Tools to start collecting data.",
      evidence: "",
    };
  }
  if (record.status === "verifying") {
    return {
      ...BASE,
      state: "not_enough_data",
      detail: "Waiting for Google to verify that you own this domain.",
      evidence: "",
      ...(record.token
        ? {
            fix: {
              summary:
                "Add this TXT record at your DNS provider. Avazal checks again while this page is open.",
              record: { type: "TXT", host: domain, value: record.token },
            },
          }
        : {}),
    };
  }
  return dataItem(record.days, record.compliance);
};

export const postmasterSetup = (
  context: PostmasterContext & { readonly accountId: string }
): PostmasterSetup => {
  const { accountId, capable, email, record } = context;
  if (record?.status === "forbidden") {
    return { _tag: "Forbidden", accountId, email };
  }
  if (!capable) {
    return { _tag: "NeedsPermission", accountId };
  }
  if (record === null) {
    return { _tag: "NotRegistered", accountId };
  }
  if (record.status === "verifying") {
    return {
      _tag: "Verifying",
      accountId,
      record: {
        type: "TXT",
        host: context.domain,
        value: record.token ?? "",
      },
    };
  }
  return { _tag: "Verified", accountId };
};
