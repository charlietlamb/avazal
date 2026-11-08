import type { Strength } from "@avazal/schema/contacts/contacts";

export interface StrengthHistory {
  readonly lastAt: Date | null;
  readonly met: number;
  readonly received: number;
  readonly sent: number;
}

const DAY_MS = 86_400_000;

export const strength = (history: StrengthHistory, now: Date): Strength => {
  if ((history.sent === 0 && history.met === 0) || history.lastAt === null) {
    return "none";
  }
  const weight = history.sent + history.received + history.met * 2;
  const days = (now.getTime() - history.lastAt.getTime()) / DAY_MS;
  if (weight >= 20 && days <= 30) {
    return "strong";
  }
  if (weight >= 5 && days <= 90) {
    return "good";
  }
  return "weak";
};
