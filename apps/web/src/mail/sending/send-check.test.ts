import { describe, expect, test } from "bun:test";
import type {
  SendBlock,
  SendWarning,
} from "@avazal/schema/mail/sending/deliverability";
import {
  acknowledgementsOf,
  confirmDescription,
  verdictCheck,
} from "./send-check";

const unreachable: SendBlock = {
  id: "recipient_domain_unreachable",
  message: "typo.example can't receive mail. Check the address for typos.",
  overridable: true,
};
const suppressed: SendBlock = {
  id: "recipient_suppressed",
  message: "gone@x.example bounced before.",
  overridable: false,
};
const fakeReply: SendWarning = {
  id: "fake_reply",
  message: "The subject starts like a reply, but this is a new conversation.",
};

describe("verdictCheck", () => {
  test("nothing to say sends straight away", () => {
    expect(verdictCheck({ blocks: [], warnings: [] })).toEqual({
      kind: "clear",
    });
  });

  test("a hard block refuses with its message even beside overridable ones", () => {
    expect(
      verdictCheck({ blocks: [unreachable, suppressed], warnings: [fakeReply] })
    ).toEqual({ kind: "refused", message: "gone@x.example bounced before." });
  });

  test("overridable blocks ask to confirm and warnings alone never hold a send", () => {
    expect(
      verdictCheck({ blocks: [unreachable], warnings: [fakeReply] })
    ).toEqual({
      kind: "confirm",
      blocks: [unreachable],
      warnings: [fakeReply],
    });
    expect(verdictCheck({ blocks: [], warnings: [fakeReply] })).toEqual({
      kind: "clear",
    });
  });

  test("confirming acknowledges every block and warning", () => {
    expect(acknowledgementsOf([unreachable], [fakeReply])).toEqual([
      "recipient_domain_unreachable",
      "fake_reply",
    ]);
    expect(confirmDescription([unreachable], [fakeReply])).toBe(
      `${unreachable.message} ${fakeReply.message}`
    );
  });
});
