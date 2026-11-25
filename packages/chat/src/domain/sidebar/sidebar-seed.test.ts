import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  SidebarSectionType,
  SlackSidebarSection,
} from "@avazal/schema/chat/sidebar/sections";
import { seedPlan } from "./sidebar-seed";

const slack = (
  type: SidebarSectionType,
  ids: readonly string[] = [],
  name: string | null = null
): SlackSidebarSection => ({
  externalId: ExternalId.make(`S_${name ?? type}`),
  type,
  name,
  emoji: null,
  conversationIds: ids.map((id) => ExternalId.make(id)),
});

const known = new Map(
  ["C1", "C2", "D1"].map((id) => [id, ConversationId.make(`chcv_${id}`)])
);

const shape = (plan: ReturnType<typeof seedPlan>) =>
  plan.sections.map((section) => [
    section.type,
    section.name,
    Array.from(section.conversationIds, String),
  ]);

describe("seedPlan", () => {
  test("keeps Slack's order and listed conversations", () => {
    const plan = seedPlan(
      [
        slack("stars", ["C1"]),
        slack("standard", ["C2", "D1"], "Launch"),
        slack("channels"),
        slack("direct_messages"),
      ],
      known
    );
    expect(shape(plan)).toEqual([
      ["stars", null, ["chcv_C1"]],
      ["standard", "Launch", ["chcv_C2", "chcv_D1"]],
      ["channels", null, []],
      ["direct_messages", null, []],
      ["slack_connect", null, []],
    ]);
    expect([plan.placed, plan.skipped]).toEqual([3, 0]);
  });

  test("drops unshown types, unknown ids and repeats", () => {
    const plan = seedPlan(
      [
        slack("unknown", ["D1"], "Agents"),
        slack("unknown", ["C1"]),
        slack("standard", ["C1", "C9"], "One"),
        slack("standard", ["C1", "C2"], "Two"),
        slack("stars"),
        slack("stars", ["C2"]),
      ],
      known
    );
    expect(shape(plan)).toEqual([
      ["standard", "One", ["chcv_C1"]],
      ["standard", "Two", ["chcv_C2"]],
      ["stars", null, []],
      ["channels", null, []],
      ["slack_connect", null, []],
      ["direct_messages", null, []],
    ]);
    expect(plan.skipped).toBe(1);
  });

  test("carries Slack's collapsed sections", () => {
    const plan = seedPlan(
      [
        { ...slack("standard", ["C1"], "Later"), collapsed: true },
        slack("channels"),
      ],
      known
    );
    expect(plan.sections.map((section) => section.collapsed)).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});
