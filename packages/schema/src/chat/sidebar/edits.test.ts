import { describe, expect, test } from "bun:test";
import { ConversationId } from "../ids";
import { applySidebarEdit, PENDING_SECTION_ID } from "./edits";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
} from "./sections";

const general = ConversationId.make("chcv_general");
const maya = ConversationId.make("chcv_maya");
const launch = SidebarSectionId.make("chss_launch");

const layout = (sections: readonly SidebarSection[]) =>
  sections.map((section) => [
    section.type,
    section.name,
    section.collapsed,
    [...section.conversationIds],
  ]);

const withLaunch = applySidebarEdit(
  DEFAULT_SECTIONS,
  { _tag: "Create", name: "Launch", conversationId: general },
  launch
);

describe("applySidebarEdit", () => {
  test("a new section goes above the built-ins and can take a conversation", () => {
    expect(layout(withLaunch)).toEqual([
      ["standard", "Launch", false, [general]],
      ["channels", null, false, []],
      ["slack_connect", null, false, []],
      ["direct_messages", null, false, []],
    ]);
  });

  test("starring adds Starred at the top and moves the conversation", () => {
    const starred = applySidebarEdit(withLaunch, {
      _tag: "Place",
      conversationId: general,
      target: "stars",
    });
    expect(layout(starred).slice(0, 2)).toEqual([
      ["stars", null, false, [general]],
      ["standard", "Launch", false, []],
    ]);
    expect(starred[0]?.id).toBe(PENDING_SECTION_ID);
    const unstarred = applySidebarEdit(starred, {
      _tag: "Place",
      conversationId: general,
      target: "home",
    });
    expect(unstarred.flatMap((section) => section.conversationIds)).toEqual([]);
  });

  test("moving puts a conversation in exactly one section", () => {
    const moved = applySidebarEdit(withLaunch, {
      _tag: "Place",
      conversationId: maya,
      target: launch,
    });
    expect(moved[0]?.conversationIds).toEqual([general, maya]);
  });

  test("only custom sections can be renamed or deleted", () => {
    const channels = DEFAULT_SECTIONS[0]?.id ?? launch;
    const renamed = applySidebarEdit(withLaunch, {
      _tag: "Rename",
      sectionId: channels,
      name: "Mine",
    });
    expect(renamed).toEqual(withLaunch);
    const deleted = applySidebarEdit(
      applySidebarEdit(withLaunch, { _tag: "Delete", sectionId: channels }),
      { _tag: "Delete", sectionId: launch }
    );
    expect(layout(deleted)).toEqual([
      ["channels", null, false, []],
      ["slack_connect", null, false, []],
      ["direct_messages", null, false, []],
    ]);
  });

  test("collapse works on any section and an empty list starts from the defaults", () => {
    const collapsed = applySidebarEdit([], {
      _tag: "Collapse",
      sectionId: DEFAULT_SECTIONS[2]?.id ?? launch,
      collapsed: true,
    });
    expect(layout(collapsed)).toEqual([
      ["channels", null, false, []],
      ["slack_connect", null, false, []],
      ["direct_messages", null, true, []],
    ]);
  });
});
