import { describe, expect, test } from "bun:test";
import type { FailureClass } from "@avazal/schema/mail/sending/deliverability";
import { classify } from "../src/domain/bounce";

describe("classify", () => {
  const cases: [string, string | undefined, FailureClass, string, string][] = [
    [
      "5.1.1",
      "550-5.1.1 The email account that you tried to reach does not exist",
      "hard",
      "5.1.1",
      "The address doesn't exist",
    ],
    ["5.1.10", undefined, "hard", "5.1.10", "The address doesn't exist"],
    [
      "4.4.1",
      "421 4.4.1 Connection timed out",
      "soft",
      "4.4.1",
      "Delivery was delayed or temporarily refused",
    ],
    [
      "5.2.2",
      "552 5.2.2 Mailbox full",
      "soft",
      "5.2.2",
      "Delivery was delayed or temporarily refused",
    ],
    [
      "5.7.1",
      "550-5.7.1 [1.2.3.4] Our system has detected that this message is likely unsolicited mail",
      "policy",
      "5.7.1",
      "Rejected as likely unsolicited mail",
    ],
    [
      "4.7.28",
      "421-4.7.28 unusual rate of unsolicited mail",
      "policy",
      "4.7.28",
      "Delayed because of an unusual rate of mail from your domain",
    ],
    [
      "5.7.26",
      "550-5.7.26 Unauthenticated email from fund.example is not accepted due to domain's DMARC policy",
      "policy",
      "5.7.26",
      "Rejected because the message failed DMARC",
    ],
    [
      "5.7.27",
      undefined,
      "policy",
      "5.7.27",
      "Rejected because the message failed SPF",
    ],
    [
      "4.7.30",
      undefined,
      "policy",
      "4.7.30",
      "Delayed because the message isn't signed with DKIM",
    ],
    [
      "4.7.32",
      undefined,
      "policy",
      "4.7.32",
      "Delayed because the From domain doesn't align with DKIM or SPF",
    ],
    [
      "5.7.25",
      undefined,
      "policy",
      "5.7.25",
      "Rejected because the sending server has no reverse DNS",
    ],
    [
      "5.7.515",
      "550 5.7.515 Access denied, sending domain fund.example doesn't meet the required authentication level.",
      "policy",
      "5.7.515",
      "Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements",
    ],
    [
      "5.0.0",
      "550 5.7.26 This mail has been blocked because the sender is unauthenticated.",
      "policy",
      "5.7.26",
      "Rejected because the message failed DMARC",
    ],
    [
      "5.0.0",
      "550 [10.2.3.4] 5.7.1 Blocked",
      "policy",
      "5.7.1",
      "Rejected as likely unsolicited mail",
    ],
    [
      "5.7.0",
      "550 5.7.0 Blocked by policy",
      "policy",
      "5.7.0",
      "Rejected by the receiving server's policy",
    ],
  ];

  for (const [status, diagnostic, klass, code, summary] of cases) {
    test(`${status} ${diagnostic?.slice(0, 24) ?? ""} is ${klass} ${code}`, () => {
      expect(classify(status, diagnostic)).toEqual({
        class: klass,
        code,
        summary,
      });
    });
  }
});
