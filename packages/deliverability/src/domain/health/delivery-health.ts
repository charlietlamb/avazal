import type { HealthItem } from "@avazal/schema/mail/sending/deliverability";
import { Duration } from "effect";
import { summaryOf } from "../bounce";
import type { DeliveryFailure } from "../dns/records";
import { rateState } from "../rate";

export const DELIVERY_WINDOW = Duration.days(30);
const RECENT_WINDOW = Duration.days(7);
const BOUNCE_THRESHOLD = 0.02;
const AUTHENTICATION_CODES = new Set([
  "5.7.26",
  "5.7.27",
  "4.7.30",
  "4.7.32",
  "5.7.515",
]);

export interface DeliveryHistory {
  readonly failures: readonly DeliveryFailure[];
  readonly now: Date;
  readonly sentRecipients: number;
}

const BOUNCE_DETAIL: Record<HealthItem["state"], string> = {
  good: "Almost every address you send to exists.",
  watch:
    "More addresses are bouncing than receivers like. Check addresses before sending.",
  action:
    "Too many addresses bounce. Receivers treat this as a sign of a bought or stale list.",
  not_enough_data: "Not enough mail sent through Avazal in 30 days to measure.",
  not_applicable: "Not enough mail sent through Avazal in 30 days to measure.",
};

const bounceItem = (history: DeliveryHistory): HealthItem => {
  const hard = new Set(
    history.failures
      .filter((failure) => failure.class === "hard")
      .map((failure) => failure.recipient)
  ).size;
  const state = rateState(hard, history.sentRecipients, BOUNCE_THRESHOLD);
  return {
    id: "bounce_rate",
    state,
    title: "Bounce rate",
    detail: BOUNCE_DETAIL[state],
    evidence: `${hard} of ${history.sentRecipients} recipients bounced in 30 days`,
    ...(state === "watch" || state === "action"
      ? {
          fix: {
            summary:
              "Avazal stops you sending to addresses that bounced. Remove them from any list you send from.",
          },
        }
      : {}),
  };
};

const byReceiver = (failures: readonly DeliveryFailure[]) => {
  const groups = new Map<string, Map<string, number>>();
  for (const failure of failures) {
    const codes = groups.get(failure.receiver) ?? new Map<string, number>();
    codes.set(failure.statusCode, (codes.get(failure.statusCode) ?? 0) + 1);
    groups.set(failure.receiver, codes);
  }
  return [...groups.entries()].map(
    ([receiver, codes]) =>
      `${receiver}: ${[...codes.entries()]
        .map(([code, count]) => `${count} × ${code} ${summaryOf(code)}`)
        .join(", ")}`
  );
};

const policyItem = (history: DeliveryHistory): HealthItem => {
  const policy = history.failures.filter(
    (failure) => failure.class === "policy"
  );
  const base = { id: "policy_rejections" as const, title: "Policy rejections" };
  if (policy.length === 0) {
    return {
      ...base,
      state: history.sentRecipients === 0 ? "not_enough_data" : "good",
      detail:
        history.sentRecipients === 0
          ? "Not enough mail sent through Avazal in 30 days to tell."
          : "No receiver rejected your mail as spam or for policy in 30 days.",
      evidence: "No policy rejections in 30 days",
    };
  }
  const recentSince = history.now.getTime() - Duration.toMillis(RECENT_WINDOW);
  const recent = policy.some(
    (failure) => failure.reportedAt.getTime() >= recentSince
  );
  const authentication = policy.some((failure) =>
    AUTHENTICATION_CODES.has(failure.statusCode)
  );
  return {
    ...base,
    state: recent ? "action" : "watch",
    detail: `${policy.length} ${policy.length === 1 ? "message was" : "messages were"} rejected by receivers' spam or policy filters in 30 days.`,
    evidence: byReceiver(policy).join("\n"),
    fix: {
      summary: authentication
        ? "These receivers reject mail that fails authentication. Fix the SPF, DKIM, and DMARC items for this domain."
        : "Send fewer messages to new contacts for a while, and only send mail people expect from you.",
    },
  };
};

export const deliveryItems = (
  history: DeliveryHistory
): readonly HealthItem[] => [bounceItem(history), policyItem(history)];

export const lastPolicyRejection = (failures: readonly DeliveryFailure[]) =>
  failures
    .filter((failure) => failure.class === "policy")
    .map((failure) => failure.reportedAt)
    .reduce<Date | undefined>(
      (latest, at) => (latest === undefined || at > latest ? at : latest),
      undefined
    );
