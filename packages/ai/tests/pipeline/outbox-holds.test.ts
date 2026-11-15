import { describe, expect, test } from "bun:test";
import { DraftId, type DraftStatus } from "@avazal/schema/mail/ai";
import { Option } from "effect";
import { draftHeldReason } from "../../src/domain/outbox/held-reason";

const DRAFT = DraftId.make("mdrf_1");
const READY: DraftStatus = {
  _tag: "Ready",
  draft: { body: "Signed.", gaps: [] },
};

const draft = { id: DRAFT, messageId: "mmsg_in", status: READY };
const inbound = { id: "mmsg_in", fromOwner: false };

describe("draftHeldReason", () => {
  test("holds a reply the owner already answered, or whose draft is gone or changed", () => {
    expect([
      draftHeldReason(DRAFT, {
        draft,
        messages: [inbound, { id: "mmsg_mine", fromOwner: true }],
      }),
      draftHeldReason(DRAFT, undefined),
      draftHeldReason(DRAFT, {
        draft: { ...draft, id: DraftId.make("mdrf_2") },
        messages: [inbound],
      }),
      draftHeldReason(DRAFT, {
        draft: { ...draft, status: { _tag: "Discarded" } },
        messages: [inbound],
      }),
    ]).toEqual([
      Option.some("ownerReplied"),
      Option.some("draftChanged"),
      Option.some("draftChanged"),
      Option.some("draftChanged"),
    ]);
  });

  test("lets an unanswered reply go out", () => {
    expect(draftHeldReason(DRAFT, { draft, messages: [inbound] })).toEqual(
      Option.none()
    );
  });
});
