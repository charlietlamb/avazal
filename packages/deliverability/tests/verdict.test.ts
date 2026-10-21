import { describe, expect, test } from "bun:test";
import {
  type VerdictContext,
  type VerdictDraft,
  verdict,
} from "../src/domain/verdict";

const draft = (overrides: Partial<VerdictDraft> = {}): VerdictDraft => ({
  attachmentNames: [],
  html: undefined,
  isReply: false,
  recipients: ["maya@contoso.example"],
  senderEmail: "charlie@fund.example",
  subject: "Pilot",
  takenSlots: [],
  text: "Hi Maya",
  ...overrides,
});

const context = (overrides: Partial<VerdictContext> = {}): VerdictContext => ({
  externalRecipientsLastDay: new Set(),
  messagesLastDay: 0,
  rejectingDomains: new Set(),
  senderAuthFailing: false,
  suppressed: new Set(),
  unreachableDomains: new Set(),
  unsafeLinks: [],
  ...overrides,
});

const ids = (input: VerdictDraft, ctx: VerdictContext) => {
  const result = verdict(input, ctx);
  return {
    blocks: result.blocks.map((block) => `${block.id}:${block.overridable}`),
    warnings: result.warnings.map((warning) => warning.id),
  };
};

describe("verdict", () => {
  test("a plain send has nothing to say", () => {
    expect(verdict(draft(), context())).toEqual({ blocks: [], warnings: [] });
  });

  test("blocks a suppressed recipient for good", () => {
    expect(
      verdict(
        draft({ recipients: ["gone@x.example", "ok@x.example"] }),
        context({ suppressed: new Set(["gone@x.example"]) })
      ).blocks
    ).toEqual([
      {
        id: "recipient_suppressed",
        message:
          "gone@x.example bounced before because the address doesn't exist. Remove it to send.",
        overridable: false,
      },
    ]);
  });

  test("an unreachable recipient domain can be sent anyway", () => {
    expect(
      ids(
        draft({ recipients: ["a@typo.example"] }),
        context({ unreachableDomains: new Set(["typo.example"]) })
      ).blocks
    ).toEqual(["recipient_domain_unreachable:true"]);
  });

  test("authentication failures and blocked attachments are hard blocks", () => {
    expect(
      ids(
        draft({ attachmentNames: ["invoice.pdf", "setup.EXE", "notes"] }),
        context({ senderAuthFailing: true })
      ).blocks
    ).toEqual(["sender_auth_failing:false", "blocked_attachment:false"]);
  });

  test("Workspace limits", () => {
    const many = Array.from(
      { length: 101 },
      (_, index) => `p${index}@x.example`
    );
    expect(ids(draft({ recipients: many }), context()).blocks).toEqual([
      "send_limit_reached:false",
    ]);
    expect(ids(draft(), context({ messagesLastDay: 2000 })).blocks).toEqual([
      "send_limit_reached:false",
    ]);
    expect(ids(draft(), context({ messagesLastDay: 1999 })).blocks).toEqual([]);
    expect(
      ids(draft({ recipients: many.slice(0, 100) }), context()).blocks
    ).toEqual([]);
    expect(
      ids(
        draft({ senderEmail: "charlie@gmail.com" }),
        context({ messagesLastDay: 500 })
      ).blocks
    ).toEqual(["send_limit_reached:false"]);
    const external = new Set(
      Array.from({ length: 3000 }, (_, index) => `e${index}@y.example`)
    );
    expect(
      ids(draft(), context({ externalRecipientsLastDay: external })).blocks
    ).toEqual(["send_limit_reached:false"]);
    expect(
      ids(
        draft({ recipients: ["colleague@fund.example"] }),
        context({ externalRecipientsLastDay: external })
      ).blocks
    ).toEqual([]);
  });

  test("a Web Risk hit can be sent anyway after confirming", () => {
    expect(
      verdict(
        draft({
          text: "See http://malware.testing.google.test/testing/malware/",
        }),
        context({
          unsafeLinks: ["http://malware.testing.google.test/testing/malware/"],
        })
      ).blocks
    ).toEqual([
      {
        id: "unsafe_link",
        message: "Google Web Risk flags malware.testing.google.test as unsafe.",
        overridable: true,
      },
    ]);
  });

  test("warnings", () => {
    expect(
      ids(
        draft({
          subject: "Re: pricing",
          text: "Deck at https://bit.ly/abc and www notes.",
          html: '<p>Read <a href="https://evil.example/login">bank.example</a></p><span style="display:none">free money</span>',
        }),
        context({ rejectingDomains: new Set(["contoso.example"]) })
      ).warnings
    ).toEqual([
      "recent_policy_rejections",
      "url_shortener",
      "mismatched_link",
      "hidden_text",
      "fake_reply",
    ]);
  });

  test("Re: on a real reply, matching link text and few recipients say nothing", () => {
    expect(
      ids(
        draft({
          isReply: true,
          subject: "Re: pricing",
          html: '<a href="https://www.fund.example/deck">fund.example/deck</a>',
          senderEmail: "charlie@gmail.com",
          recipients: Array.from({ length: 20 }, (_, i) => `p${i}@x.example`),
        }),
        context()
      )
    ).toEqual({ blocks: [], warnings: [] });
  });

  test("many recipients from a personal mailbox", () => {
    expect(
      ids(
        draft({
          senderEmail: "charlie@gmail.com",
          recipients: Array.from({ length: 21 }, (_, i) => `p${i}@x.example`),
        }),
        context()
      ).warnings
    ).toEqual(["many_recipients"]);
  });

  test("a proposed time that got booked warns but never blocks", () => {
    const result = verdict(
      draft({ takenSlots: ["Thu 29 Oct 2pm GMT"] }),
      context()
    );
    expect(result.blocks).toEqual([]);
    expect(result.warnings).toEqual([
      {
        id: "slot_taken",
        message:
          "Thu 29 Oct 2pm GMT got booked after this draft was written. Regenerate for new times.",
      },
    ]);
  });
});
