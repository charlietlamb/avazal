import { describe, expect, test } from "bun:test";
import {
  type DraftFacts,
  type SkipReason,
  shouldDraft,
} from "../../src/domain/drafts/should-draft";

const OWNER = "olive@acme.test";

const facts = (overrides: Partial<DraftFacts> = {}): DraftFacts => ({
  trigger: "automatic",
  answering: "m2",
  answeringSentAt: new Date("2026-10-19T09:00:00Z"),
  answerableSince: null,
  ownerEmails: [OWNER],
  draftsEnabled: true,
  latestInboundTab: "needs_reply",
  contactThreads: 3,
  currentDraftMessageId: null,
  messages: [
    { id: "m1", fromOwner: true, to: "Maya <maya@fund.example>" },
    { id: "m2", fromOwner: false, to: `Olive <${OWNER}>, Sam <sam@acme.test>` },
  ],
  ...overrides,
});

describe("shouldDraft", () => {
  test("writes a draft for the latest inbound message when every rule holds", () => {
    expect(shouldDraft(facts())).toEqual({ _tag: "Write", messageId: "m2" });
  });

  test("drafts for mail sent to a send-as alias", () => {
    const toAlias = facts({
      ownerEmails: [OWNER, "billing@acme.test"],
      messages: [
        { id: "m2", fromOwner: false, to: "Billing <billing@acme.test>" },
      ],
    });
    expect(shouldDraft(toAlias)).toEqual({ _tag: "Write", messageId: "m2" });
  });

  test("skips with the reason of the first rule that fails", () => {
    const cases: readonly [Partial<DraftFacts>, SkipReason][] = [
      [
        { messages: [{ id: "m1", fromOwner: true, to: "maya@fund.example" }] },
        "no_inbound",
      ],
      [
        {
          messages: [
            ...facts().messages,
            { id: "m3", fromOwner: true, to: "maya@fund.example" },
          ],
        },
        "owner_sent_last",
      ],
      [{ answering: "m1" }, "superseded"],
      [{ draftsEnabled: false }, "drafts_disabled"],
      [{ latestInboundTab: "other" }, "not_needs_reply"],
      [{ latestInboundTab: null }, "not_needs_reply"],
      [
        { messages: [{ id: "m2", fromOwner: false, to: "sam@acme.test" }] },
        "owner_not_in_to",
      ],
      [{ contactThreads: 0 }, "unknown_sender"],
      [{ currentDraftMessageId: "m2" }, "draft_exists"],
      [{ answerableSince: new Date("2026-10-19T10:00:00Z") }, "too_old"],
    ];
    expect(
      cases.map(([overrides]) => {
        const decision = shouldDraft(facts(overrides));
        return decision._tag === "Skip" ? decision.reason : decision._tag;
      })
    ).toEqual(cases.map(([, reason]) => reason));
  });

  test("a draft for an older message does not block a new one", () => {
    expect(shouldDraft(facts({ currentDraftMessageId: "m0" }))).toEqual({
      _tag: "Write",
      messageId: "m2",
    });
  });

  test("an explicit request bypasses the settings, tab, To, sender and existing-draft rules", () => {
    const requested = facts({
      trigger: "requested",
      draftsEnabled: false,
      latestInboundTab: "updates",
      contactThreads: 0,
      currentDraftMessageId: "m2",
      messages: [{ id: "m2", fromOwner: false, to: "list@acme.test" }],
    });
    expect(shouldDraft(requested)).toEqual({ _tag: "Write", messageId: "m2" });
  });

  test("a message inside the answerable window still drafts, and a request ignores the window", () => {
    const since = new Date("2026-10-19T08:00:00Z");
    expect([
      shouldDraft(facts({ answerableSince: since })),
      shouldDraft(
        facts({
          trigger: "requested",
          answerableSince: new Date("2026-10-19T10:00:00Z"),
        })
      ),
    ]).toEqual([
      { _tag: "Write", messageId: "m2" },
      { _tag: "Write", messageId: "m2" },
    ]);
  });

  test("an explicit request after the owner's own last email writes a follow-up to it", () => {
    const followUp = [
      { id: "m3", fromOwner: true, to: "maya@fund.example" },
    ] as const;
    expect([
      shouldDraft(
        facts({
          trigger: "requested",
          messages: [...facts().messages, ...followUp],
        })
      ),
      shouldDraft(facts({ trigger: "requested", messages: followUp })),
    ]).toEqual([
      { _tag: "Write", messageId: "m3" },
      { _tag: "Write", messageId: "m3" },
    ]);
  });
});
