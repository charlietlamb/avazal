import { Schema } from "effect";
import { ConversationId } from "./chat-ids";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
} from "./chat-sidebar-sections";

export const PENDING_SECTION_ID = SidebarSectionId.make("chss_pending");

const SectionName = Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(80));

export const SidebarTarget = Schema.Union(
  SidebarSectionId,
  Schema.Literal("stars", "home")
);
export type SidebarTarget = typeof SidebarTarget.Type;

export const SidebarEdit = Schema.Union(
  Schema.TaggedStruct("Create", {
    name: SectionName,
    conversationId: Schema.NullOr(ConversationId),
  }),
  Schema.TaggedStruct("Rename", {
    sectionId: SidebarSectionId,
    name: SectionName,
  }),
  Schema.TaggedStruct("Collapse", {
    sectionId: SidebarSectionId,
    collapsed: Schema.Boolean,
  }),
  Schema.TaggedStruct("Delete", { sectionId: SidebarSectionId }),
  Schema.TaggedStruct("Place", {
    conversationId: ConversationId,
    target: SidebarTarget,
  })
);
export type SidebarEdit = typeof SidebarEdit.Type;

const section = (
  id: SidebarSectionId,
  type: "stars" | "standard",
  name: string | null
): SidebarSection => ({
  id,
  type,
  name,
  emoji: null,
  collapsed: false,
  conversationIds: [],
});

const without = (
  sections: readonly SidebarSection[],
  conversationId: ConversationId
) =>
  sections.map((entry) =>
    entry.conversationIds.includes(conversationId)
      ? {
          ...entry,
          conversationIds: entry.conversationIds.filter(
            (id) => id !== conversationId
          ),
        }
      : entry
  );

const addTo = (
  sections: readonly SidebarSection[],
  sectionId: SidebarSectionId,
  conversationId: ConversationId
) =>
  sections.map((entry) =>
    entry.id === sectionId
      ? {
          ...entry,
          conversationIds: [...entry.conversationIds, conversationId],
        }
      : entry
  );

const update = (
  sections: readonly SidebarSection[],
  sectionId: SidebarSectionId,
  change: Partial<SidebarSection>
) =>
  sections.map((entry) =>
    entry.id === sectionId ? { ...entry, ...change } : entry
  );

const BUILT_IN_AFTER: ReadonlySet<SidebarSection["type"]> = new Set([
  "slack_connect",
  "channels",
  "direct_messages",
]);

const insertBeforeBuiltIns = (
  sections: readonly SidebarSection[],
  added: SidebarSection
) => {
  const at = sections.findIndex((entry) => BUILT_IN_AFTER.has(entry.type));
  return at === -1
    ? [...sections, added]
    : [...sections.slice(0, at), added, ...sections.slice(at)];
};

const withStars = (
  sections: readonly SidebarSection[],
  newId: SidebarSectionId
) =>
  sections.some((entry) => entry.type === "stars")
    ? sections
    : [section(newId, "stars", null), ...sections];

const place = (
  sections: readonly SidebarSection[],
  conversationId: ConversationId,
  target: SidebarTarget,
  newId: SidebarSectionId
) => {
  const cleared = without(sections, conversationId);
  if (target === "home") {
    return cleared;
  }
  const starred = target === "stars" ? withStars(cleared, newId) : cleared;
  const into =
    target === "stars"
      ? starred.find((entry) => entry.type === "stars")?.id
      : target;
  return into === undefined ? starred : addTo(starred, into, conversationId);
};

export const applySidebarEdit = (
  current: readonly SidebarSection[],
  edit: SidebarEdit,
  newId: SidebarSectionId = PENDING_SECTION_ID
): readonly SidebarSection[] => {
  const sections = current.length === 0 ? DEFAULT_SECTIONS : current;
  switch (edit._tag) {
    case "Create": {
      const created = insertBeforeBuiltIns(
        sections,
        section(newId, "standard", edit.name)
      );
      return edit.conversationId === null
        ? created
        : place(created, edit.conversationId, newId, newId);
    }
    case "Rename":
      return sections.map((entry) =>
        entry.id === edit.sectionId && entry.type === "standard"
          ? { ...entry, name: edit.name }
          : entry
      );
    case "Collapse":
      return update(sections, edit.sectionId, { collapsed: edit.collapsed });
    case "Delete":
      return sections.filter(
        (entry) => entry.id !== edit.sectionId || entry.type !== "standard"
      );
    case "Place":
      return place(sections, edit.conversationId, edit.target, newId);
    default:
      return edit satisfies never;
  }
};
