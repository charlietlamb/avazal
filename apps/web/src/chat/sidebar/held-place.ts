import type { SidebarRow } from "@avazal/schema/chat/api/read";

interface RowGroup {
  readonly rows: readonly SidebarRow[];
}

const heldAs = (row: SidebarRow, held: SidebarRow): SidebarRow =>
  row.conversation.id === held.conversation.id
    ? { ...row, mentions: held.mentions, unread: held.unread }
    : row;

const shownIds = (groups: readonly RowGroup[]) =>
  new Set(
    groups.flatMap((group) => group.rows).map((row) => row.conversation.id)
  );

export const placeHeld = <Group extends RowGroup>(
  rows: readonly SidebarRow[],
  held: SidebarRow | null,
  place: (rows: readonly SidebarRow[]) => readonly Group[]
): readonly Group[] => {
  const placed = place(rows);
  if (held === null) {
    return placed;
  }
  const shown = shownIds(placed);
  const live = new Map(rows.map((row) => [row.conversation.id, row]));
  return place(rows.map((row) => heldAs(row, held))).flatMap((group) => {
    const kept = group.rows.flatMap((row) => {
      const current = live.get(row.conversation.id);
      return current !== undefined && shown.has(row.conversation.id)
        ? [current]
        : [];
    });
    return kept.length === 0 && group.rows.length > 0
      ? []
      : [{ ...group, rows: kept }];
  });
};
