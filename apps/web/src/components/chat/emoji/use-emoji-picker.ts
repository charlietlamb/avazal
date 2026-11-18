import { useVirtualizer } from "@tanstack/react-virtual";
import { type KeyboardEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useOpenLink } from "@/chat/connect/provider-links";
import { emojiGlyph, skinToneName } from "@/chat/emoji/emoji";
import { EMOJI_CATEGORIES, searchEmojiNames } from "@/chat/emoji/emoji-search";
import { recordEmoji, useFrequentEmoji } from "@/chat/emoji/frequent-emoji";
import { nextEmojiIndex } from "@/components/chat/emoji/emoji-grid-nav";
import {
  EMOJI_HEADING_PX,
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

/* Rows and offsets are read here, outside the compiled components, so the React Compiler cannot cache a stale window. */
export function useEmojiPicker(onPick: (name: string) => void) {
  const { capabilities, emoji, workspaceName } = useChatDirectory();
  const open = useOpenLink();
  const frequent = useFrequentEmoji();
  const [{ category, query }, setView] = useState({
    category: "search",
    query: "",
  });
  const [selected, setSelected] = useState<number | null>(null);
  const { value: storedTone, store } = useStoredValue(
    "avazal:emoji-skin-tone",
    ""
  );
  const tone = EMOJI_TONES.find(
    (candidate) => String(candidate.tone) === storedTone
  )?.tone;
  const grid = useRef<HTMLFieldSetElement>(null);
  const custom = capabilities?.customEmoji ? [...emoji.keys()] : [];
  const needle = query
    .trim()
    .toLowerCase()
    .replaceAll(":", "")
    .replaceAll(" ", "_");
  const searching = needle !== "";
  const browse = emojiRows(
    [
      {
        tab: "search",
        label: "Frequently used",
        names: frequent.filter(
          (name) => !emojiGlyph(name, emoji).text?.startsWith(":")
        ),
      },
      ...EMOJI_CATEGORIES.map((item) => ({
        tab: item.name,
        label: item.label,
        names: item.names,
      })),
      { tab: "custom", label: workspaceName ?? "Custom", names: custom },
    ].filter((section) => section.names.length > 0)
  );
  const results = [
    ...new Set([
      ...custom.filter((name) => name.toLowerCase().includes(needle)),
      ...searchEmojiNames(query),
    ]),
  ];
  const rows = searching
    ? emojiRows([{ tab: "search", label: "Search results", names: results }])
    : browse;
  const names = rows.flatMap((row) => (row.kind === "emoji" ? row.names : []));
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
  const offset = virtualizer.scrollOffset ?? 0;
  const heading = headingAt(rows, offset);
  const current = heading?.kind === "heading" ? heading : undefined;
  const next = rows.find(
    (row) => row.kind === "heading" && row.offset > offset
  );
  const headingShift = next
    ? Math.min(0, next.offset - offset - EMOJI_HEADING_PX)
    : 0;
  const atEnd =
    offset > 0 &&
    offset + (virtualizer.scrollRect?.height ?? 0) >=
      virtualizer.getTotalSize() - 1;
  const last = rows.findLast((row) => row.kind === "heading");
  const shown = atEnd && last?.kind === "heading" ? last : current;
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
    flushSync(() => {
      setView({ category: tab, query: "" });
      setSelected(null);
    });
    const target =
      tab === "search"
        ? 0
        : browse.find((row) => row.kind === "heading" && row.tab === tab)
            ?.offset;
    virtualizer.scrollToOffset(target ?? virtualizer.getTotalSize());
  };
  const search = (value: string) => {
    setView({ category: "search", query: value });
    setSelected(null);
    virtualizer.scrollToOffset(0);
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
    heading: current?.label ?? null,
    headingOffset: current?.offset ?? null,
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
