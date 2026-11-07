import type {
  DomainHealth,
  HealthItem,
  HealthItemId,
  HealthState,
  RampProgress,
} from "@avazal/schema/mail/sending/deliverability";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { dayMonth, weekdayName } from "@avazal/ui/lib/time/time-label";

export const SENDING_HEALTH_DESCRIPTION =
  "Whether receivers trust mail from your domains.";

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

export interface HealthGroup {
  readonly evidence: boolean;
  readonly items: readonly HealthItemId[];
  readonly suppressedOn?: HealthItemId;
  readonly title: string;
  readonly trailing: string;
}

export const HEALTH_GROUPS: readonly HealthGroup[] = [
  {
    title: "Authentication",
    trailing: "DNS records that prove mail is yours",
    items: ["managed_by_google", "spf", "dkim", "dmarc"],
    evidence: false,
  },
  {
    title: "Delivery",
    trailing: "Last 30 days",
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

export const openFixItem = (health: DomainHealth): HealthItemId | undefined =>
  health.items.find((item) => item.state === "action" && item.fix)?.id;

export const checkableDomains = (domains: readonly DomainHealth[]) =>
  domains
    .filter((health) => health.state !== "not_applicable")
    .map((health) => health.domain);

export const failedRechecks = (
  domains: readonly string[] | undefined,
  results: readonly PromiseSettledResult<DomainHealth>[] | undefined
): ReadonlySet<string> =>
  new Set(
    (domains ?? []).filter(
      (_, index) => results?.[index]?.status === "rejected"
    )
  );

const SECONDS_AGE = /^\d+s$/;

export const checkedLabel = (age: string) =>
  SECONDS_AGE.test(age) ? "Checked just now" : `Checked ${age} ago`;

const WEEK_MS = 7 * 86_400_000;

const dayLabel = (at: Date, now: Date, timeZone?: string) =>
  at.getTime() - now.getTime() < WEEK_MS
    ? weekdayName(at, timeZone)
    : dayMonth(at, timeZone);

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
