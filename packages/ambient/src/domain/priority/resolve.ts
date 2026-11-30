import type { ChatAuthorKind } from "@avazal/chat/domain/rosters";
import type { Classification } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type {
  Owed,
  Verdict,
  VerdictReason,
} from "@avazal/schema/ambient/verdict";
import { Duration } from "effect";

export interface ViewerFacts {
  readonly author: ChatAuthorKind;
  readonly direct: boolean;
  readonly duplicate: boolean;
  readonly owner: boolean;
  readonly shared: boolean;
  readonly thread: boolean;
}

export interface Judged {
  readonly at: Date;
  readonly facts: ViewerFacts;
  readonly key: string;
  readonly label: Classification;
  readonly sender: string;
}

interface Dated {
  readonly at: Date;
  readonly sender: string;
  readonly verdict: Verdict;
}

const { asksAction, incident } = DEFAULT_AMBIENT_POLICY.thresholds;
export const URGENT_PER_SENDER = 3;
const BUDGET_WINDOW = Duration.toMillis(Duration.hours(24));

const isIncident = (label: Classification) =>
  (label.incidentP ?? 0) >= incident;

const asks = (label: Classification) => (label.asksActionP ?? 0) >= asksAction;

const reaches = (facts: ViewerFacts) => facts.direct || facts.thread;

const fromCustomer = (facts: ViewerFacts) =>
  facts.shared && (facts.author === "external" || facts.author === "guest");

const urgentAllowed = (label: Classification, facts: ViewerFacts) =>
  (label.type === "bug" || label.type === "other") &&
  facts.author !== "app" &&
  (reaches(facts) || facts.owner) &&
  !facts.duplicate;

const reasonOf = (label: Classification, facts: ViewerFacts): VerdictReason => {
  if (isIncident(label)) {
    return urgentAllowed(label, facts) ? "incident" : "incident_held";
  }
  if (reaches(facts) && asks(label)) {
    return facts.direct ? "direct_ask" : "thread_ask";
  }
  if (facts.owner) {
    return "owner";
  }
  if (fromCustomer(facts) && label.type === "bug") {
    return "customer_bug";
  }
  if (fromCustomer(facts) && asks(label)) {
    return "customer_ask";
  }
  return facts.author === "app" && !reaches(facts) ? "automated" : "default";
};

const owedOf = (label: Classification, facts: ViewerFacts): Owed | null => {
  if (fromCustomer(facts) && (asks(label) || label.type === "bug")) {
    return "customer";
  }
  if (!asks(label)) {
    return null;
  }
  if (facts.direct) {
    return "direct";
  }
  return facts.thread ? "thread" : null;
};

const PRIORITY_OF = {
  incident: "urgent",
  incident_held: "attention",
  over_budget: "attention",
  direct_ask: "attention",
  thread_ask: "attention",
  owner: "attention",
  customer_bug: "attention",
  customer_ask: "attention",
  automated: "quiet",
  default: "normal",
} as const satisfies Record<VerdictReason, Verdict["priority"]>;

export const resolve = (label: Classification, facts: ViewerFacts): Verdict => {
  const reason = reasonOf(label, facts);
  return {
    priority: PRIORITY_OF[reason],
    type: label.type,
    reason,
    owed: owedOf(label, facts),
  };
};

export const withinBudget = <T extends Dated>(
  entries: readonly T[]
): readonly T[] => {
  const urgentAt = new Map<string, number[]>();
  return entries.map((entry) => {
    if (entry.verdict.priority !== "urgent") {
      return entry;
    }
    const time = entry.at.getTime();
    const recent = (urgentAt.get(entry.sender) ?? []).filter(
      (earlier) => time - earlier < BUDGET_WINDOW
    );
    if (recent.length >= URGENT_PER_SENDER) {
      return {
        ...entry,
        verdict: {
          ...entry.verdict,
          priority: "attention",
          reason: "over_budget",
        },
      };
    }
    urgentAt.set(entry.sender, [...recent, time]);
    return entry;
  });
};

export const gateUrgent = (verdict: Verdict, urgentLive: boolean): Verdict =>
  verdict.priority === "urgent" && !urgentLive
    ? { ...verdict, priority: "attention", reason: "incident_held" }
    : verdict;

export const judge = (
  entries: readonly Judged[],
  urgentLive: boolean
): ReadonlyMap<string, Verdict> => {
  const budgeted = withinBudget(
    entries
      .toSorted((a, b) => a.at.getTime() - b.at.getTime())
      .map((entry) => ({
        ...entry,
        verdict: resolve(entry.label, entry.facts),
      }))
  );
  return new Map(
    budgeted.map(({ key, verdict }) => [key, gateUrgent(verdict, urgentLive)])
  );
};
