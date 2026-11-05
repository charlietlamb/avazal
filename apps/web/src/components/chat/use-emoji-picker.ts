import { type KeyboardEvent, useRef, useState } from "react";
import { emojiGlyph, skinToneName } from "@/chat/emoji";
import { EMOJI_CATEGORIES, searchEmojiNames } from "@/chat/emoji-search";
import { recordEmoji, useFrequentEmoji } from "@/chat/frequent-emoji";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { nextEmojiIndex } from "@/components/chat/emoji-grid-nav";
import { useStoredValue } from "@/lib/use-stored-value";
export const EMOJI_TONES = [
  { tone: undefined, label: "No skin tone" },
  { tone: 2, label: "Light" },
  { tone: 3, label: "Medium-light" },
  { tone: 4, label: "Medium" },
  { tone: 5, label: "Medium-dark" },
  { tone: 6, label: "Dark" },
] as const;

export function useEmojiPicker(onPick: (name: string) => void) {
  const { capabilities, emoji, workspaceName } = useChatDirectory();
  const open = useOpenLink();
  const frequent = useFrequentEmoji();
  const [category, setCategory] = useState("search");
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState<string | null>(null);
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
  const selected = EMOJI_CATEGORIES.find((item) => item.name === category);
  const validFrequent = frequent.filter(
    (name) => !emojiGlyph(name, emoji).text?.startsWith(":")
  );
  const search =
    needle === ""
      ? []
      : [
          ...new Set([
            ...custom.filter((name) => name.toLowerCase().includes(needle)),
            ...searchEmojiNames(query),
          ]),
        ];
  const listed =
    category === "search" && needle !== ""
      ? [{ label: "Search results", names: search }]
      : [
          ...(category === "search"
            ? [{ label: "Frequently used", names: validFrequent }]
            : []),
          {
            label:
              selected?.label ??
              (category === "custom"
                ? (workspaceName ?? "Custom")
                : "Smileys & people"),
            names:
              category === "custom"
                ? custom
                : (selected?.names ?? EMOJI_CATEGORIES[0]?.names ?? []),
          },
        ];
  const sections = listed.map((section, index) => ({
    ...section,
    start: listed
      .slice(0, index)
      .reduce((count, item) => count + item.names.length, 0),
  }));
  const names = listed.flatMap((section) => section.names);
  const shown =
    highlighted !== null && names.includes(highlighted)
      ? highlighted
      : names[0];
  const pick = (name: string) => {
    const value = skinToneName(name, emoji, tone);
    recordEmoji(value);
    onPick(value);
  };
  const move = (event: KeyboardEvent, index: number) => {
    const next = nextEmojiIndex(
      listed.map((section) => section.names.length),
      index,
      event.key
    );
    if (next === null) {
      return;
    }
    event.preventDefault();
    grid.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };
  return {
    capabilities,
    open,
    category,
    setCategory,
    query,
    setQuery,
    setHighlighted,
    tone,
    store,
    grid,
    sections,
    shown,
    pick,
    move,
  };
}
