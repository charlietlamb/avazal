import type {
  DomainHealth,
  HealthItem,
  HealthState,
} from "@avazal/schema/deliverability";

export type HealthTone = "ok" | "warning" | "error" | "neutral";

export interface HealthStateView {
  readonly label: string;
  readonly tone: HealthTone;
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

export const missingDkimDomains = (domains: readonly DomainHealth[]) =>
  domains
    .filter((health) =>
      health.items.some(
        (item: HealthItem) => item.id === "dkim" && item.state === "action"
      )
    )
    .map((health) => health.domain);

const SECONDS_AGE = /^\d+s$/;

export const checkedLabel = (age: string) =>
  SECONDS_AGE.test(age) ? "Checked just now." : `Checked ${age} ago.`;
