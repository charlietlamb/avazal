import { describe, expect, test } from "bun:test";
import type { OwedItem } from "@avazal/schema/assistant/owed";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { MemberId } from "@avazal/schema/principal";
import { DateTime } from "effect";
import {
  type OwedPages,
  owedItems,
  withoutAsk,
} from "@/components/chat/owed/owed-cache";
import {
  claimable,
  owedNote,
  owedSections,
  owedTarget,
} from "@/components/chat/owed/owed-view";

const ask = (id: string, overrides: Partial<OwedItem> = {}): OwedItem => ({
  ref: { source: "chat", conversationId: "chcv_support", id },
  conversationName: "support",
  author: { name: "Leo Park", external: true },
  preview: "Does the usage API take idempotency keys?",
  askedAt: DateTime.unsafeMake("2026-11-28T22:00:00Z"),
  group: "yours",
  reason: "direct",
  urgent: false,
  stage: "open",
  ...overrides,
});

const pagesOf = (...pages: (readonly OwedItem[])[]): OwedPages => ({
  pages: pages.map((items) => ({ items })),
  pageParams: pages.map(() => null),
});

describe("Owed view", () => {
  test("splits asks into Yours then Customers waiting and drops an empty section", () => {
    const customer = ask("2", { group: "customers", reason: "customer" });
    expect(
      owedSections([customer, ask("1")]).map(({ label, items }) => [
        label,
        items.length,
      ])
    ).toEqual([
      ["Yours", 1],
      ["Customers waiting", 1],
    ]);
    expect(owedSections([ask("1")]).map(({ group }) => group)).toEqual([
      "yours",
    ]);
  });

  test("an ask claimed by someone else says who and offers no Claim", () => {
    const claimed = ask("1", {
      claimedBy: {
        memberId: MemberId.make("mem_dana"),
        name: "Dana Whitfield",
      },
      stage: "claimed",
    });
    expect(owedNote(claimed)).toBe("Claimed by Dana");
    expect(claimable(claimed)).toBe(false);
    expect(owedNote(ask("2"))).toBe("asked you");
    expect(claimable(ask("2"))).toBe(true);
  });

  test("opens the ask in its conversation and thread", () => {
    expect(owedTarget(ask("1792.1", { threadId: "1792.0" }))).toEqual({
      kind: "conversation",
      conversationId: ConversationId.make("chcv_support"),
      threadId: ExternalId.make("1792.0"),
      messageId: ExternalId.make("1792.1"),
    });
    expect(
      owedTarget(
        ask("1", {
          ref: { source: "chat", conversationId: "support", id: "1" },
        })
      )
    ).toBeNull();
  });

  test("a mark removes only that ask, across pages", () => {
    const pages = pagesOf([ask("1"), ask("2")], [ask("3")]);
    const left = withoutAsk(pages, ask("2").ref);
    expect(owedItems(left).map(({ ref }) => ref.id)).toEqual(["1", "3"]);
    expect(withoutAsk(undefined, ask("1").ref)).toBeUndefined();
  });
});
