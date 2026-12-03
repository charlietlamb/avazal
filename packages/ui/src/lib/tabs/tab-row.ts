interface Keyed {
  readonly key: string;
}

export interface TabRow<Entry extends Keyed> {
  readonly inline: readonly Entry[];
  readonly overflow: readonly Entry[];
}

export interface TabFit {
  readonly available: number;
  readonly gap: number;
  readonly more: number;
  readonly widths: ReadonlyMap<string, number>;
}

const INLINE_TAB_LIMIT = 10;

export const tabRow = <Entry extends Keyed>(
  entries: readonly Entry[],
  activeKey: string,
  limit = INLINE_TAB_LIMIT
): TabRow<Entry> => {
  if (entries.length <= limit) {
    return { inline: entries, overflow: [] };
  }
  const leading = entries.slice(0, limit);
  const active = entries.find((entry) => entry.key === activeKey);
  const inline =
    active === undefined || leading.includes(active)
      ? leading
      : [...leading.slice(0, limit - 1), active];
  const inlineEntries = new Set(inline);
  return {
    inline,
    overflow: entries.filter((entry) => !inlineEntries.has(entry)),
  };
};

const rowWidth = <Entry extends Keyed>(row: TabRow<Entry>, fit: TabFit) => {
  const items = [
    ...row.inline.map((entry) => fit.widths.get(entry.key) ?? 0),
    ...(row.overflow.length === 0 ? [] : [fit.more]),
  ];
  return (
    items.reduce((total, width) => total + width, 0) +
    fit.gap * Math.max(items.length - 1, 0)
  );
};

export const fitTabRow = <Entry extends Keyed>(
  entries: readonly Entry[],
  activeKey: string,
  fit: TabFit,
  limit = INLINE_TAB_LIMIT
): TabRow<Entry> => {
  const most = Math.min(entries.length, limit);
  for (let count = most; count > 1; count -= 1) {
    const row = tabRow(entries, activeKey, count);
    if (rowWidth(row, fit) <= fit.available) {
      return row;
    }
  }
  return tabRow(entries, activeKey, 1);
};
