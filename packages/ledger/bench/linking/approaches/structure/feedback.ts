import type { LinkInput } from "../../../../src/links/link-input";
import type { Example } from "./cards";

export interface Feedback {
  readonly example: Example;
  readonly observedAt: number;
  readonly organizationId: string;
}

export interface FeedbackConfig {
  readonly budget: number;
  readonly labels: readonly Feedback[];
}

export const selectExamples = (
  labels: readonly Feedback[],
  focal: LinkInput,
  count: number
): readonly Example[] => {
  const time = Date.parse(focal.occurredAt);
  const eligible = labels
    .filter(
      ({ observedAt, organizationId }) =>
        observedAt < time && organizationId === focal.organizationId
    )
    .sort((a, b) => b.observedAt - a.observedAt);
  const confirmed = eligible.filter(
    ({ example }) => example.verdict === "confirmed"
  );
  const rejected = eligible.filter(
    ({ example }) => example.verdict === "rejected"
  );
  return Array.from(
    { length: Math.min(count, Math.max(confirmed.length, rejected.length)) },
    (_, i) => [confirmed[i], rejected[i]]
  )
    .flat()
    .filter((item) => item !== undefined)
    .slice(0, count)
    .map(({ example }) => example);
};
