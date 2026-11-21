import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { NO_FILTERS } from "@/chat/search/search-filters";
import { liftSearchOperators } from "@/chat/search/search-operators";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const now = new Date(2026, 10, 21, 12);
const board = chatBoard(now);
const base = fixtureMembers(board)[0] as Member;
const channelBase = fixtureConversation(
  board.conversations[0] as (typeof board.conversations)[number]
);

const person = (id: string, name: string, displayName: string | null) => ({
  ...base,
  externalId: ExternalId.make(id),
  name,
  displayName,
  deleted: false,
});

const place = (
  id: `chcv_${string}`,
  overrides: Partial<Conversation>
): Conversation => ({
  ...channelBase,
  id: ConversationId.make(id),
  ...overrides,
});

const maya = person("U0MAYA", "Maya Chen", "maya");
const mark = person("U0MARK", "Mark Ruiz", null);
const marta = person("U0MARTA", "Marta Ruiz", null);
const me = ExternalId.make("U0ME");
const design = place("chcv_design", { kind: "channel", name: "design" });
const mayaDm = place("chcv_maya", {
  kind: "dm",
  name: null,
  dmMemberId: maya.externalId,
});

const places = {
  conversations: [design, mayaDm],
  me,
  members: [maya, mark, marta],
  now,
};

const lift = (raw: string) => liftSearchOperators(raw, NO_FILTERS, places);

describe("liftSearchOperators", () => {
  test("people and places become filters, the rest stays as text", () => {
    expect(lift("launch plan from:@maya in:#design")).toEqual({
      query: "launch plan",
      filters: { ...NO_FILTERS, from: maya.externalId, in: design.id },
    });
    expect(lift("in:@maya from:me").filters).toMatchObject({
      in: mayaDm.id,
      from: me,
    });
  });

  test("names match whole names, display names or a unique first name", () => {
    expect(lift("from:maya.chen").filters.from).toBe(maya.externalId);
    expect(lift("from:mark").filters.from).toBe(mark.externalId);
    expect(lift("from:ruiz")).toEqual({
      query: "from:ruiz",
      filters: NO_FILTERS,
    });
  });

  test("unknown places and quoted operators stay in the text", () => {
    expect(lift('in:#nowhere "from:maya"').query).toBe(
      'in:#nowhere "from:maya"'
    );
  });

  test("date operators narrow one span", () => {
    expect(lift("budget during:march").filters.date).toBe(
      "2026-03-01..2026-03-31"
    );
    expect(lift("during:december").filters.date).toBe("2025-12-01..2025-12-31");
    expect(lift("after:2026-09-01 before:2026-10-01").filters.date).toBe(
      "2026-09-02..2026-09-30"
    );
    expect(lift("on:yesterday").filters.date).toBe("2026-11-20..2026-11-20");
    expect(lift("during:2025 after:2025-06-30").filters.date).toBe(
      "2025-07-01..2025-12-31"
    );
    expect(lift("after:someday").query).toBe("after:someday");
  });
});
