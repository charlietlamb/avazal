import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type SidebarSection,
  SidebarSectionId,
  type SidebarSectionType,
  type SlackSidebarSection,
} from "@avazal/schema/chat/sidebar/sections";
import { Option } from "effect";
import { resyncDrafts } from "./sidebar-resync";
import { seedPlan } from "./sidebar-seed";

const slack = (
  type: SidebarSectionType,
  ids: readonly string[] = [],
  extra: Partial<SlackSidebarSection> = {}
): SlackSidebarSection => ({
  externalId: ExternalId.make(`S_${extra.name ?? type}`),
  type,
  name: null,
  emoji: null,
  conversationIds: ids.map((id) => ExternalId.make(id)),
  ...extra,
});

const known = new Map(
  ["C1", "C2", "C3"].map((id) => [id, ConversationId.make(`chcv_${id}`)])
);

const stored = (
  plan: ReturnType<typeof seedPlan>,
  change: (section: SidebarSection) => SidebarSection = (section) => section
): readonly SidebarSection[] =>
  plan.sections.map((section, index) =>
    change({
      id: SidebarSectionId.make(`chss_${index}`),
      type: section.type,
      name: section.name,
      emoji: section.emoji,
      collapsed: section.collapsed,
      conversationIds: section.conversationIds,
    })
  );

const before = seedPlan(
  [slack("stars"), slack("channels"), slack("direct_messages")],
  known
);
const after = seedPlan(
  [
    slack("stars", ["C1"]),
    slack("standard", ["C2", "C3"], { name: "Projects", collapsed: true }),
    slack("channels"),
    slack("direct_messages"),
  ],
  known
);

describe("resyncDrafts", () => {
  test("follows Slack while the sidebar still matches the last import", () => {
    const drafts = Option.getOrThrow(
      resyncDrafts(stored(before), before, after)
    );
    expect(
      drafts.map((draft) => [
        draft.id,
        draft.type,
        draft.name,
        draft.collapsed,
        Array.from(draft.conversationIds, String),
      ])
    ).toEqual([
      ["chss_0", "stars", null, false, ["chcv_C1"]],
      [null, "standard", "Projects", true, ["chcv_C2", "chcv_C3"]],
      ["chss_1", "channels", null, false, []],
      ["chss_2", "direct_messages", null, false, []],
      ["chss_3", "slack_connect", null, false, []],
    ]);
  });

  test("keeps a collapse made in Avazal unless Slack changed it", () => {
    const drafts = Option.getOrThrow(
      resyncDrafts(
        stored(before, (section) =>
          section.type === "channels"
            ? { ...section, collapsed: true }
            : section
        ),
        before,
        after
      )
    );
    expect(drafts.map((draft) => draft.collapsed)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });

  test("stops following once the sidebar was edited in Avazal", () => {
    expect(
      Option.isNone(
        resyncDrafts(
          stored(before, (section) =>
            section.type === "channels"
              ? {
                  ...section,
                  conversationIds: [ConversationId.make("chcv_C3")],
                }
              : section
          ),
          before,
          after
        )
      )
    ).toBe(true);
  });

  test("still follows when conversations Slack listed were imported after the seed", () => {
    const listed = seedPlan(
      [
        slack("standard", ["C1", "C2", "C3"], { name: "Projects" }),
        slack("channels"),
      ],
      known
    );
    const seededEarlier = stored(listed, (section) =>
      section.type === "standard"
        ? { ...section, conversationIds: [ConversationId.make("chcv_C2")] }
        : section
    );
    expect(Option.isSome(resyncDrafts(seededEarlier, listed, after))).toBe(
      true
    );
    expect(
      Option.isNone(
        resyncDrafts(
          stored(listed, (section) =>
            section.type === "standard"
              ? {
                  ...section,
                  conversationIds: [
                    ConversationId.make("chcv_C3"),
                    ConversationId.make("chcv_C1"),
                  ],
                }
              : section
          ),
          listed,
          after
        )
      )
    ).toBe(true);
  });
});
