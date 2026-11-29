import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";

const ROW_PX = 28;
const SECTION_GAP_PX = 12;

export type SidebarEntry =
  | {
      readonly first: boolean;
      readonly group: SidebarGroup;
      readonly key: string;
      readonly kind: "section";
    }
  | {
      readonly group: SidebarGroup;
      readonly key: string;
      readonly kind: "row";
      readonly row: SidebarRow;
    };

export interface WindowedSection {
  readonly first: boolean;
  readonly group: SidebarGroup;
  readonly header: boolean;
  readonly rows: readonly SidebarRow[];
}

export const sidebarEntries = (
  groups: readonly SidebarGroup[]
): readonly SidebarEntry[] =>
  groups.flatMap((group, index) => [
    { first: index === 0, group, key: group.section.id, kind: "section" },
    ...group.rows.map((row) => ({
      group,
      key: row.conversation.id,
      kind: "row" as const,
      row,
    })),
  ]);

export const entrySize = (entry: SidebarEntry | undefined) =>
  entry?.kind === "section" && !entry.first ? ROW_PX + SECTION_GAP_PX : ROW_PX;

export const windowedSections = (
  entries: readonly SidebarEntry[]
): readonly WindowedSection[] => {
  const sections: (WindowedSection & { readonly rows: SidebarRow[] })[] = [];
  for (const entry of entries) {
    const last = sections.at(-1);
    if (
      entry.kind === "row" &&
      last?.group.section.id === entry.group.section.id
    ) {
      last.rows.push(entry.row);
      continue;
    }
    sections.push(
      entry.kind === "section"
        ? { first: entry.first, group: entry.group, header: true, rows: [] }
        : { first: false, group: entry.group, header: false, rows: [entry.row] }
    );
  }
  return sections;
};
