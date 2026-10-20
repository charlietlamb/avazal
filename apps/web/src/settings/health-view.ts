import type {
  DomainHealth,
  HealthItem,
  HealthItemId,
  HealthState,
  RampProgress,
} from "@avazal/schema/deliverability";
import type { StatusTone } from "@avazal/ui/components/status-pill";

export interface HealthStateView {
  readonly label: string;
  readonly tone: StatusTone;
}

export const HEALTH_STATE_VIEW: Record<HealthState, HealthStateView> = {
  good: { label: "Good", tone: "ok" },
  watch: { label: "Watch", tone: "warning" },
  action: { label: "Needs action", tone: "error" },
  not_enough_data: { label: "Not enough data", tone: "neutral" },
  not_applicable: { label: "Nothing to set up", tone: "neutral" },
};

const SUMMARY: Record<HealthState, string> = {
  good: "No known problems with this domain.",
  watch: "Mail is sending. A few things are worth a look.",
  action: "Something here is hurting delivery. Fix the items marked below.",
  not_enough_data: "Not enough data yet to say this domain is healthy.",
  not_applicable: "Google handles authentication for this address.",
};

export const domainSummary = (health: DomainHealth) => SUMMARY[health.state];

export interface HealthGroup {
  readonly description: (domain: string) => string;
  readonly evidence: boolean;
  readonly items: readonly HealthItemId[];
  readonly suppressedOn?: HealthItemId;
  readonly title: string;
}

export const HEALTH_GROUPS: readonly HealthGroup[] = [
  {
    title: "Authentication",
    description: (domain) =>
      `DNS records that prove mail from ${domain} really comes from you.`,
    items: ["managed_by_google", "spf", "dkim", "dmarc"],
    evidence: false,
  },
  {
    title: "Delivery",
    description: () =>
      "How receivers handled mail you sent through Avazal in the last 30 days.",
    items: ["bounce_rate", "policy_rejections"],
    evidence: true,
    suppressedOn: "bounce_rate",
  },
];

export const groupItems = (
  health: DomainHealth,
  group: HealthGroup
): readonly HealthItem[] => {
  const ids = new Set(group.items);
  return health.items.filter((item) => ids.has(item.id));
};

export const missingDkimDomains = (domains: readonly DomainHealth[]) =>
  domains
    .filter((health) =>
      health.items.some((item) => item.id === "dkim" && item.state === "action")
    )
    .map((health) => health.domain);

const SECONDS_AGE = /^\d+s$/;

export const checkedLabel = (age: string) =>
  SECONDS_AGE.test(age) ? "Checked just now." : `Checked ${age} ago.`;

const WEEK_MS = 7 * 86_400_000;

const dayLabel = (at: Date, now: Date, timeZone?: string) =>
  new Intl.DateTimeFormat(
    "en-GB",
    at.getTime() - now.getTime() < WEEK_MS
      ? { weekday: "long", timeZone }
      : { day: "numeric", month: "short", timeZone }
  ).format(at);

export const rampSummary = (
  ramp: RampProgress,
  now: Date,
  timeZone?: string
) => {
  const week = `Week ${ramp.week} of ${ramp.weeks}.`;
  const held = ramp.held
    ? ` Held at ${ramp.limitToday} a day after a recent bounce.`
    : "";
  const next = ramp.nextIncrease
    ? ` Rises to ${ramp.nextIncrease.perDay} a day on ${dayLabel(ramp.nextIncrease.on, now, timeZone)}.`
    : ` Warm-up ends on ${dayLabel(ramp.endsOn, now, timeZone)}.`;
  return `${week}${held}${next}`;
};

export const rampShare = (ramp: RampProgress) =>
  ramp.limitToday === 0 ? 0 : Math.min(ramp.sentToday / ramp.limitToday, 1);
