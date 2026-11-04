import { type KeyboardEvent, useRef, useState } from "react";
import { emojiGlyph, skinToneName } from "@/chat/emoji";
import { EMOJI_CATEGORIES, searchEmojiNames } from "@/chat/emoji-search";
import { recordEmoji, useFrequentEmoji } from "@/chat/frequent-emoji";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useStoredValue } from "@/lib/use-stored-value";
export const EMOJI_TONES = [undefined, 2, 3, 4, 5, 6];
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
    (candidate) => String(candidate) === storedTone
  );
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
  const sections =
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
  const names = sections.flatMap((section) => section.names);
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
    const offsets: Readonly<Record<string, number>> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 9,
      ArrowUp: -9,
      Home: -index,
      End: names.length - index - 1,
    };
    const offset = offsets[event.key];
    if (offset === undefined) {
      return;
    }
    event.preventDefault();
    const next = Math.max(0, Math.min(names.length - 1, index + offset));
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
