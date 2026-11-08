import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  isBuiltInSection,
  missingDefaults,
  SHOWN_SECTION_TYPES,
  type SidebarSectionType,
  type SlackSidebarSection,
} from "@avazal/schema/chat/sidebar/sections";

export interface SeedSection {
  readonly collapsed: boolean;
  readonly conversationIds: readonly ConversationId[];
  readonly emoji: string | null;
  readonly externalId: string | null;
  readonly name: string | null;
  readonly type: SidebarSectionType;
}

export interface SidebarSeedPlan {
  readonly placed: number;
  readonly sections: readonly SeedSection[];
  readonly skipped: number;
}

export const seedPlan = (
  sections: readonly SlackSidebarSection[],
  known: ReadonlyMap<string, ConversationId>
): SidebarSeedPlan => {
  const taken = new Set<ConversationId>();
  const builtIns = new Set<SidebarSectionType>();
  let skipped = 0;
  const kept = sections
    .filter((section) => {
      if (
        !SHOWN_SECTION_TYPES.has(section.type) ||
        builtIns.has(section.type)
      ) {
        return false;
      }
      if (isBuiltInSection(section.type)) {
        builtIns.add(section.type);
      }
      return true;
    })
    .map((section): SeedSection => {
      const conversationIds: ConversationId[] = [];
      for (const externalId of section.conversationIds) {
        const id = known.get(externalId);
        if (id === undefined) {
          skipped += 1;
        } else if (!taken.has(id)) {
          taken.add(id);
          conversationIds.push(id);
        }
      }
      return {
        type: section.type,
        collapsed: section.collapsed ?? false,
        name: section.type === "standard" ? section.name : null,
        emoji: section.emoji,
        externalId: section.externalId,
        conversationIds,
      };
    });
  const missing = missingDefaults(
    new Set(kept.map((section) => section.type))
  ).map(
    (section): SeedSection => ({
      type: section.type,
      collapsed: false,
      name: null,
      emoji: null,
      externalId: null,
      conversationIds: [],
    })
  );
  return {
    sections: [...kept, ...missing],
    placed: taken.size,
    skipped,
  };
};
