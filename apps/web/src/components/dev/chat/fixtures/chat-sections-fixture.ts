import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
  type SidebarSectionType,
} from "@avazal/schema/chat/sidebar/sections";
import { conversationIdOf } from "@/components/dev/chat/fixtures/chat-fixture-board";

const section = (
  key: string,
  type: SidebarSectionType,
  externalIds: readonly string[],
  extra: Partial<SidebarSection> = {}
): SidebarSection => ({
  id: SidebarSectionId.make(`chss_${key}`),
  type,
  name: null,
  emoji: null,
  collapsed: false,
  conversationIds: externalIds.map(conversationIdOf),
  ...extra,
});

export const IMPORTED_SECTIONS: readonly SidebarSection[] = [
  section("starred", "stars", ["C0CUSTOMERS", "D0MAYA"]),
  section("launch", "standard", ["C0DESIGN", "C0LEADERSHIP", "D0DANIEL"], {
    name: "Launch",
  }),
  section("partners", "standard", ["C0NORTHWIND"], {
    name: "Partners",
    collapsed: true,
  }),
  ...DEFAULT_SECTIONS,
];
