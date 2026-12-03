import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type KeyboardEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useOpenLink } from "@/chat/connect/provider-links";
import { emojiGlyph, skinToneName } from "@/chat/emoji/emoji";
import { EMOJI_CATEGORIES, searchEmojiNames } from "@/chat/emoji/emoji-search";
import { recordEmoji, useFrequentEmoji } from "@/chat/emoji/frequent-emoji";
import { nextEmojiIndex } from "@/components/chat/emoji/emoji-grid-nav";
import {
  EMOJI_HEADING_PX,
  type EmojiRow,
  emojiRowSize,
  emojiRows,
  headingAt,
  rowOfEmoji,
  sectionSizes,
} from "@/components/chat/emoji/emoji-picker-rows";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useStoredValue } from "@/lib/storage/use-stored-value";

export const EMOJI_TONES = [
  { tone: undefined, label: "No skin tone" },
  { tone: 2, label: "Light" },
  { tone: 3, label: "Medium-light" },
  { tone: 4, label: "Medium" },
  { tone: 5, label: "Medium-dark" },
  { tone: 6, label: "Dark" },
] as const;

const CATEGORY_SECTIONS = EMOJI_CATEGORIES.map(({ name, label, names }) => ({
  tab: name,
  label,
  names,
}));

const emojiHeading = (
  rows: readonly EmojiRow[],
  {
    offset,
    height,
    size,
  }: { readonly offset: number; readonly height: number; readonly size: number }
) => {
  const heading = headingAt(rows, offset);
  const current = heading?.kind === "heading" ? heading : undefined;
  const next = rows.find(
    (row) => row.kind === "heading" && row.offset > offset
  );
  const headingShift = next
    ? Math.min(0, next.offset - offset - EMOJI_HEADING_PX)
    : 0;
  const atEnd = offset > 0 && offset + height >= size - 1;
  const last = rows.findLast((row) => row.kind === "heading");
  const shown = atEnd && last?.kind === "heading" ? last : current;
  return {
    heading: current?.label ?? null,
    headingOffset: current?.offset ?? null,
    headingShift,
    shown,
  };
};

/* Rows and offsets are read here, outside the compiled components, so the React Compiler cannot cache a stale window. */
export function useEmojiPicker(onPick: (name: string) => void) {
  const { capabilities, emoji, workspaceName } = useChatDirectory();
  const open = useOpenLink();
  const frequent = useFrequentEmoji();
  const [view, setView] = useState({ category: "search", query: "" });
  const { category, query } = view;
  const [selected, setSelected] = useState<number | null>(null);
  const { value: storedTone, store } = useStoredValue(
    "avazal:emoji-skin-tone",
    ""
  );
  const tone = EMOJI_TONES.find(
    (candidate) => String(candidate.tone) === storedTone
  )?.tone;
  const grid = useRef<HTMLFieldSetElement>(null);
  const hasCustom = capabilities?.customEmoji === true;
  const custom = useMemo(
    () => (hasCustom ? [...emoji.keys()] : []),
    [emoji, hasCustom]
  );
  const browse = useMemo(
    () =>
      emojiRows(
        [
          {
            tab: "search",
            label: "Frequently used",
            names: frequent.filter(
              (name) => !emojiGlyph(name, emoji).text?.startsWith(":")
            ),
          },
          ...CATEGORY_SECTIONS,
          { tab: "custom", label: workspaceName ?? "Custom", names: custom },
        ].filter((section) => section.names.length > 0)
      ),
    [custom, emoji, frequent, workspaceName]
  );
  const rows = useMemo(() => {
    const needle = query
      .trim()
      .toLowerCase()
      .replaceAll(":", "")
      .replaceAll(" ", "_");
    if (needle === "") {
      return browse;
    }
    const names = [
      ...new Set([
        ...custom.filter((name) => name.toLowerCase().includes(needle)),
        ...searchEmojiNames(query),
      ]),
    ];
    return emojiRows([{ tab: "search", label: "Search results", names }]);
  }, [browse, custom, query]);
  const searching = rows !== browse;
  const names = useMemo(
    () => rows.flatMap((row) => (row.kind === "emoji" ? row.names : [])),
    [rows]
  );
  const virtualizer = useVirtualizer({
    count: rows.length,
    estimateSize: (index) => emojiRowSize(rows[index]),
    getItemKey: (index) => {
      const row = rows[index];
      return row?.kind === "emoji" ? `${row.section}:${row.start}` : index;
    },
    getScrollElement: () => grid.current,
    initialRect: { width: 361, height: 309 },
    overscan: 4,
    scrollPaddingStart: EMOJI_HEADING_PX,
  });
  const { heading, headingOffset, headingShift, shown } = emojiHeading(rows, {
    offset: virtualizer.scrollOffset ?? 0,
    height: virtualizer.scrollRect?.height ?? 0,
    size: virtualizer.getTotalSize(),
  });
  const scroll = useRef<{ readonly offset: number | null } | null>(null);
  useLayoutEffect(() => {
    const next = scroll.current;
    if (next !== null) {
      scroll.current = null;
      virtualizer.scrollToOffset(next.offset ?? virtualizer.getTotalSize());
    }
  }, [view, virtualizer]);
  const active = selected ?? (searching ? 0 : null);
  const focusing = useRef<number | null>(null);
  const claimFocus = (cell: HTMLButtonElement | null) => {
    if (cell && Number(cell.dataset.index) === focusing.current) {
      focusing.current = null;
      cell.focus({ preventScroll: true });
    }
  };
  const select = (index: number, focus = true) => {
    setSelected(index);
    virtualizer.scrollToIndex(rowOfEmoji(rows, index), { align: "auto" });
    if (focus) {
      focusing.current = index;
      claimFocus(
        grid.current?.querySelector<HTMLButtonElement>(
          `[data-index="${index}"]`
        ) ?? null
      );
    }
  };
  const jump = (tab: string) => {
    const target =
      tab === "search"
        ? 0
        : browse.find((row) => row.kind === "heading" && row.tab === tab)
            ?.offset;
    scroll.current = { offset: target ?? null };
    setView({ category: tab, query: "" });
    setSelected(null);
  };
  const search = (value: string) => {
    scroll.current = { offset: 0 };
    setView({ category: "search", query: value });
    setSelected(null);
  };
  const pick = (name: string) => {
    const value = skinToneName(name, emoji, tone);
    recordEmoji(value);
    onPick(value);
  };
  const move = (event: KeyboardEvent, index: number | null, focus = true) => {
    const next =
      index === null ? 0 : nextEmojiIndex(sectionSizes(rows), index, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    select(next, focus);
  };
  const enter = (tab: string) => {
    const section = rows.find(
      (row) => row.kind === "heading" && row.tab === tab
    )?.section;
    const first = rows.find(
      (row) => row.kind === "emoji" && row.section === section
    );
    select(active ?? (first?.kind === "emoji" ? first.start : 0));
  };
  return {
    addEmoji: capabilities?.linkOut ? () => open("workspace") : null,
    category,
    tab: searching ? "search" : (shown?.tab ?? category),
    heading,
    headingOffset,
    headingShift,
    query,
    searching,
    search,
    jump,
    tone,
    store,
    grid,
    rows,
    items: virtualizer.getVirtualItems(),
    size: virtualizer.getTotalSize(),
    names,
    active,
    preview: active === null ? null : (names[active] ?? null),
    setSelected,
    claimFocus,
    pick,
    move,
    enter,
  };
}
