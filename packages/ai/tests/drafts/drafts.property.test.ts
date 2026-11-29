import { describe, expect, test } from "bun:test";
import { Draft, Tab } from "@avazal/schema/mail/ai";
import { assertProperty } from "@avazal/testing/property/runs";
import { Arbitrary, Either, FastCheck, Schema } from "effect";
import {
  type DraftFacts,
  shouldDraft,
} from "../../src/domain/drafts/should-draft";

const OWNER = "olive@acme.test";

const message = FastCheck.record({
  id: FastCheck.constantFrom("m1", "m2", "m3", "m4"),
  fromOwner: FastCheck.boolean(),
  to: FastCheck.constantFrom(
    `Olive <${OWNER}>`,
    `sam@acme.test, ${OWNER}`,
    "sam@acme.test"
  ),
});

const automaticFacts = FastCheck.record({
  trigger: FastCheck.constant("automatic" as const),
  answering: FastCheck.constantFrom("m1", "m2", "m3", "m4"),
  answeringSentAt: FastCheck.constant(new Date("2026-10-19T09:00:00Z")),
  answerableSince: FastCheck.constant(null),
  ownerEmails: FastCheck.constant([OWNER]),
  draftsEnabled: FastCheck.boolean(),
  latestInboundTab: FastCheck.option(Arbitrary.make(Tab), { nil: null }),
  contactThreads: FastCheck.nat(5),
  currentDraftMessageId: FastCheck.option(FastCheck.constantFrom("m1", "m2"), {
    nil: null,
  }),
  messages: FastCheck.array(message, { minLength: 1, maxLength: 5 }),
});

const isWrite = (facts: DraftFacts) => shouldDraft(facts)._tag === "Write";

describe("draft decision properties", () => {
  test("never drafts when the owner sent the last message", () => {
    assertProperty(
      FastCheck.property(automaticFacts, (facts) => {
        const last = { id: "m9", fromOwner: true, to: "maya@fund.example" };
        expect(isWrite({ ...facts, messages: [...facts.messages, last] })).toBe(
          false
        );
      })
    );
  });

  test("never drafts when the owner is only cc'd on the latest inbound message", () => {
    assertProperty(
      FastCheck.property(automaticFacts, (facts) => {
        const latest = { id: "m9", fromOwner: false, to: "sam@acme.test" };
        expect(
          isWrite({
            ...facts,
            answering: "m9",
            messages: [...facts.messages, latest],
          })
        ).toBe(false);
      })
    );
  });

  test("never drafts for a sender the owner has never emailed", () => {
    assertProperty(
      FastCheck.property(automaticFacts, (facts) => {
        expect(isWrite({ ...facts, contactThreads: 0 })).toBe(false);
      })
    );
  });
});

const decodeDraft = Schema.decodeUnknownEither(Draft);

const draftInput = FastCheck.record({
  tokens: FastCheck.array(FastCheck.integer({ min: 1, max: 6 }), {
    maxLength: 5,
  }),
  gapIds: FastCheck.array(FastCheck.integer({ min: 1, max: 6 }), {
    maxLength: 5,
  }),
});

describe("Draft gap token properties", () => {
  test("decodes exactly when every token has one gap and every gap has a token", () => {
    assertProperty(
      FastCheck.property(draftInput, ({ tokens, gapIds }) => {
        const body = `Reply ${tokens.map((id) => `{{gap:${id}}}`).join(" and ")}.`;
        const gaps = gapIds.map((id) => ({
          id,
          label: `gap ${id}`,
          question: "Which?",
        }));
        const tokenSet = new Set(tokens);
        const gapSet = new Set(gapIds);
        const consistent =
          gapSet.size === gapIds.length &&
          tokenSet.size === gapSet.size &&
          [...tokenSet].every((id) => gapSet.has(id));
        expect(Either.isRight(decodeDraft({ body, gaps }))).toBe(consistent);
      })
    );
  });
});
