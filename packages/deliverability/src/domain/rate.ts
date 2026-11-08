import type { HealthState } from "@avazal/schema/mail/sending/deliverability";

const Z_95 = 1.96;

export interface Interval {
  readonly lower: number;
  readonly upper: number;
}

export const wilson = (count: number, total: number, z = Z_95): Interval => {
  if (total === 0) {
    return { lower: 0, upper: 1 };
  }
  const rate = count / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const centre = (rate + z2 / (2 * total)) / denominator;
  const margin =
    (z * Math.sqrt((rate * (1 - rate)) / total + z2 / (4 * total * total))) /
    denominator;
  return {
    lower: Math.max(0, centre - margin),
    upper: Math.min(1, centre + margin),
  };
};

export const rateState = (
  count: number,
  total: number,
  threshold: number
): HealthState => {
  if (total === 0) {
    return "not_enough_data";
  }
  const { lower, upper } = wilson(count, total);
  if (upper < threshold) {
    return "good";
  }
  if (lower >= threshold) {
    return "action";
  }
  return count / total >= threshold ? "watch" : "not_enough_data";
};
