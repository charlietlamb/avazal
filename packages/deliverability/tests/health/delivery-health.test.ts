import { describe, expect, test } from "bun:test";
import { toMailAccountId } from "@avazal/schema/mail/events";
import type { FailureClass } from "@avazal/schema/mail/sending/deliverability";
import type { DeliveryFailure } from "../../src/domain/dns/records";
import {
  deliveryItems,
  lastPolicyRejection,
} from "../../src/domain/health/delivery-health";

const NOW = new Date("2026-10-19T12:00:00Z");
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

const failure = (
  recipient: string,
  failureClass: FailureClass,
  statusCode: string,
  reportedAt: Date
): DeliveryFailure => ({
  reportMessageId: `mmsg_${recipient}`,
  recipient,
  accountId: toMailAccountId("macc_a"),
  organizationId: "org_a",
  outboxId: null,
  sentMessageId: null,
  statusCode,
  class: failureClass,
  receiver: recipient.split("@")[1] ?? "",
  diagnostic: null,
  reportedAt,
});

const bounces = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    failure(`gone${index}@x.example`, "hard", "5.1.1", daysAgo(3))
  );

const states = (sentRecipients: number, failures: readonly DeliveryFailure[]) =>
  deliveryItems({ now: NOW, sentRecipients, failures }).map((item) => [
    item.id,
    item.state,
  ]);

describe("deliveryItems", () => {
  test("bounce rate uses the Wilson rule", () => {
    expect(states(0, [])).toEqual([
      ["bounce_rate", "not_enough_data"],
      ["policy_rejections", "not_enough_data"],
    ]);
    expect(states(212, bounces(1))[0]).toEqual([
      "bounce_rate",
      "not_enough_data",
    ]);
    expect(states(500, [])[0]).toEqual(["bounce_rate", "good"]);
    expect(states(10, bounces(10))[0]).toEqual(["bounce_rate", "action"]);
    expect(states(100, bounces(3))[0]).toEqual(["bounce_rate", "watch"]);
  });

  test("a recent policy rejection needs action and groups by receiver", () => {
    const [, policy] = deliveryItems({
      now: NOW,
      sentRecipients: 40,
      failures: [
        failure("maya@contoso.example", "policy", "5.7.515", daysAgo(1)),
        failure("bo@contoso.example", "policy", "5.7.515", daysAgo(2)),
        failure("ann@gmail.com", "policy", "5.7.1", daysAgo(20)),
      ],
    });
    expect(policy).toEqual({
      id: "policy_rejections",
      title: "Policy rejections",
      state: "action",
      detail:
        "3 messages were rejected by receivers' spam or policy filters in 30 days.",
      evidence:
        "contoso.example: 2 × 5.7.515 Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements\ngmail.com: 1 × 5.7.1 Rejected as likely unsolicited mail",
      fix: {
        summary:
          "These receivers reject mail that fails authentication. Fix the SPF, DKIM, and DMARC items for this domain.",
      },
    });
  });

  test("an older rejection is watch and no rejection is good", () => {
    expect(
      states(40, [failure("ann@gmail.com", "policy", "5.7.1", daysAgo(20))])[1]
    ).toEqual(["policy_rejections", "watch"]);
    expect(states(40, [])[1]).toEqual(["policy_rejections", "good"]);
  });

  test("lastPolicyRejection is the newest policy failure", () => {
    expect(
      lastPolicyRejection([
        failure("a@x.example", "policy", "5.7.1", daysAgo(5)),
        failure("b@x.example", "hard", "5.1.1", daysAgo(1)),
        failure("c@x.example", "policy", "5.7.1", daysAgo(2)),
      ])
    ).toEqual(daysAgo(2));
    expect(lastPolicyRejection([])).toBeUndefined();
  });
});
