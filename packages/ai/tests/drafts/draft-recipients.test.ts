import { describe, expect, test } from "bun:test";
import type { RecipientMessage } from "@avazal/mail/domain/replies/reply-recipients";
import {
  draftRecipients,
  recipientEmails,
} from "../../src/domain/drafts/draft-recipients";

const OWNER = "olive@acme.test";

const inbound: RecipientMessage = {
  fromAddress: "Maya Chen <maya@fund.example>",
  toAddress: `Olive <${OWNER}>, sam@acme.test`,
  ccAddress: "jo@fund.example",
  fromOwner: false,
  headers: {},
};

describe("draftRecipients", () => {
  test("suggests reply-all without the owner when nothing was edited", () => {
    expect(
      draftRecipients({
        draft: { recipients: null },
        messages: [inbound],
        ownAddresses: [OWNER],
      })
    ).toEqual({
      to: ["Maya Chen <maya@fund.example>", "sam@acme.test"],
      cc: ["jo@fund.example"],
    });
  });

  test("the owner's saved edit wins over the suggestion", () => {
    const edited = { to: ["maya@fund.example"], cc: [] };
    expect(
      draftRecipients({
        draft: { recipients: edited },
        messages: [inbound],
        ownAddresses: [OWNER],
      })
    ).toBe(edited);
  });

  test("a mailing list post suggests only its sender", () => {
    expect(
      draftRecipients({
        draft: { recipients: null },
        messages: [
          {
            ...inbound,
            toAddress: "list@lists.example",
            headers: { "list-id": "<list.lists.example>" },
          },
        ],
        ownAddresses: [OWNER],
      })
    ).toEqual({ to: ["Maya Chen <maya@fund.example>"], cc: [] });
  });
});

describe("recipientEmails", () => {
  test("is every To and Cc address once, which is who a meeting invite goes to", () => {
    expect(
      recipientEmails({
        to: ["Maya Chen <MAYA@fund.example>", "sam@acme.test"],
        cc: ["maya@fund.example"],
      })
    ).toEqual(["maya@fund.example", "sam@acme.test"]);
  });
});
