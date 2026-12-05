import type { JudgeQuestion } from "../../../../src/links/judge";

export const cutoff = 0.7;

export const noul = (name: string, instructions: string): JudgeQuestion => ({
  name,
  instructions,
  criteria: {
    true: "The supplied evidence establishes the claim.",
    false: "The evidence is missing, ambiguous, or contradicts the claim.",
  },
});

export const probability = (
  answers: Readonly<Record<string, number>>,
  key: string
) => {
  const p = answers[key];
  return p !== undefined && p >= 0 && p <= 1 ? p : 0;
};
