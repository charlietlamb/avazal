import type { ConversationId } from "@avazal/schema/chat-ids";
import type {
  SidebarSectionType,
  SlackSidebarSection,
} from "@avazal/schema/chat-sidebar-sections";

export interface SeedSection {
  readonly conversationIds: readonly ConversationId[];
  readonly emoji: string | null;
  readonly externalId: string | null;
  readonly name: string | null;
  readonly type: SidebarSectionType;
}

export interface SeedPlan {
  readonly placed: number;
  readonly sections: readonly SeedSection[];
  readonly skipped: number;
}

const STORED: ReadonlySet<SidebarSectionType> = new Set([
  "stars",
  "standard",
  "slack_connect",
  "channels",
  "direct_messages",
]);

const REQUIRED: readonly SidebarSectionType[] = ["channels", "direct_messages"];

const blank = (type: SidebarSectionType): SeedSection => ({
  type,
  name: null,
  emoji: null,
  externalId: null,
  conversationIds: [],
});

export const seedPlan = (
  sections: readonly SlackSidebarSection[],
  known: ReadonlyMap<string, ConversationId>
): SeedPlan => {
  const taken = new Set<ConversationId>();
  const builtIns = new Set<SidebarSectionType>();
  let skipped = 0;
  const kept = sections
    .filter((section) => {
      if (!STORED.has(section.type) || builtIns.has(section.type)) {
        return false;
      }
      if (section.type !== "standard") {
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
        name: section.type === "standard" ? section.name : null,
        emoji: section.emoji,
        externalId: section.externalId,
        conversationIds,
      };
    });
  const missing = REQUIRED.filter(
    (type) => !kept.some((section) => section.type === type)
  ).map(blank);
  return {
    sections: [...kept, ...missing],
    placed: taken.size,
    skipped,
  };
};
