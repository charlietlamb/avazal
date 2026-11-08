import type {
  HealthItem,
  HealthState,
} from "@avazal/schema/mail/sending/deliverability";

const SEVERITY: Record<HealthState, number> = {
  not_applicable: 0,
  good: 1,
  not_enough_data: 2,
  watch: 3,
  action: 4,
};

export const worstOf = (states: Iterable<HealthState>): HealthState => {
  let worst: HealthState = "not_applicable";
  for (const state of states) {
    if (SEVERITY[state] > SEVERITY[worst]) {
      worst = state;
    }
  }
  return worst;
};

const needsAttention = (item: HealthItem) =>
  item.state === "action" || item.state === "watch";

export interface HealthSummary {
  readonly attention: readonly HealthItem[];
  readonly state: HealthState;
}

export const summarise = (items: readonly HealthItem[]): HealthSummary => ({
  state: worstOf(items.map((item) => item.state)),
  attention: items
    .filter(needsAttention)
    .toSorted((left, right) => SEVERITY[right.state] - SEVERITY[left.state]),
});
