import { describe, expect, test } from "bun:test";
import { SEARCH_PAGE, type SearchParams } from "@avazal/schema/chat/api/search";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  isEmptyPlan,
  onlyMessages,
  searchPlan,
  wantsProvider,
} from "./search-plan";

const params = (overrides: Partial<SearchParams> = {}): SearchParams => ({
  workspaceId: ChatWorkspaceId.make("chws_one"),
  q: "refund northwind",
  type: "messages",
  threads: false,
  sort: "relevant",
  limit: SEARCH_PAGE,
  ...overrides,
});

describe("searchPlan", () => {
  test("collapses whitespace and keeps filters", () => {
    expect(
      searchPlan(
        params({
          q: "  refund \n  northwind ",
          in: ConversationId.make("chcv_billing"),
          from: ExternalId.make("U0PRIYA"),
          has: "link",
          sort: "newest",
        })
      )
    ).toEqual({
      text: "refund northwind",
      scope: "all",
      conversationId: ConversationId.make("chcv_billing"),
      fromMemberId: ExternalId.make("U0PRIYA"),
      after: null,
      before: null,
      has: "link",
      threadsOnly: false,
      sort: "newest",
      limit: 20,
    });
  });

  test("the DMs type narrows the scope", () => {
    expect(searchPlan(params({ type: "dms" })).scope).toBe("direct");
  });

  test("a blank query with no filters is empty", () => {
    expect(isEmptyPlan(searchPlan(params({ q: "   " })))).toBe(true);
    expect(isEmptyPlan(searchPlan(params({ q: "", has: "pin" })))).toBe(false);
  });
});

describe("wantsProvider", () => {
  const plan = searchPlan(params());

  test("asks the provider when local results run short", () => {
    expect(wantsProvider("all", plan, 3)).toBe(true);
    expect(wantsProvider("messages", plan, 3)).toBe(true);
    expect(wantsProvider("dms", plan, 0)).toBe(true);
  });

  test("never for a full page, other types, empty or thread-only plans", () => {
    expect(wantsProvider("messages", plan, 20)).toBe(false);
    expect(wantsProvider("people", plan, 0)).toBe(false);
    expect(wantsProvider("messages", searchPlan(params({ q: "" })), 0)).toBe(
      false
    );
    expect(
      wantsProvider("messages", searchPlan(params({ threads: true })), 0)
    ).toBe(false);
  });
});

describe("onlyMessages", () => {
  test("plain text also searches files, people and channels", () => {
    expect(onlyMessages(searchPlan(params()))).toBe(false);
  });

  test("a message filter narrows the search to messages", () => {
    expect(
      onlyMessages(searchPlan(params({ from: ExternalId.make("U1") })))
    ).toBe(true);
    expect(
      onlyMessages(searchPlan(params({ after: new Date(2026, 0, 1) })))
    ).toBe(true);
  });
});
