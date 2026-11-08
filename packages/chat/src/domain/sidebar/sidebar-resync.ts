import type {
  SidebarSection,
  SidebarSectionId,
} from "@avazal/schema/chat/sidebar/sections";
import { Option } from "effect";
import type { SeedSection, SidebarSeedPlan } from "./sidebar-seed";

export interface ResyncDraft extends SeedSection {
  readonly id: SidebarSectionId | null;
}

/* Conversations imported since the last seed are known now but were skipped then, so the stored list may be a subsequence of the replayed plan. */
const keptInOrder = (stored: readonly string[], seeded: readonly string[]) => {
  let next = 0;
  for (const id of seeded) {
    if (stored[next] === id) {
      next += 1;
    }
  }
  return next === stored.length;
};

const untouched = (current: SidebarSection, seeded: SeedSection) =>
  current.type === seeded.type &&
  current.name === seeded.name &&
  current.emoji === seeded.emoji &&
  keptInOrder(current.conversationIds, seeded.conversationIds);

export const resyncDrafts = (
  current: readonly SidebarSection[],
  previous: SidebarSeedPlan,
  next: SidebarSeedPlan
): Option.Option<readonly ResyncDraft[]> => {
  if (
    current.length !== previous.sections.length ||
    current.some((section, index) => {
      const seeded = previous.sections[index];
      return seeded === undefined || !untouched(section, seeded);
    })
  ) {
    return Option.none();
  }
  const keyOf = (section: SeedSection) => section.externalId ?? section.type;
  const before = new Map(
    previous.sections.map((section, index) => [
      keyOf(section),
      { seeded: section, stored: current[index] },
    ])
  );
  return Option.some(
    next.sections.map((section) => {
      const match = before.get(keyOf(section));
      const slackMoved = match?.seeded.collapsed !== section.collapsed;
      return {
        ...section,
        id: match?.stored?.id ?? null,
        collapsed:
          match?.stored === undefined || slackMoved
            ? section.collapsed
            : match.stored.collapsed,
      };
    })
  );
};
