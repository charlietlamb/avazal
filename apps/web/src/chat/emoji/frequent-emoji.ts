import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

const STORAGE_KEY = "avazal:chat-emoji-uses";
const SHOWN = 8;

const DEFAULT_FREQUENT: readonly string[] = [
  "eyes",
  "white_check_mark",
  "raised_hands",
  "fire",
  "+1",
  "tada",
  "pray",
  "joy",
];

type EmojiUses = Readonly<Record<string, number>>;

const NO_USES: EmojiUses = {};

const uses = storedStore(
  STORAGE_KEY,
  Schema.Record({ key: Schema.String, value: Schema.Number }),
  NO_USES
);

export const rankEmoji = (counts: EmojiUses): readonly string[] => {
  const used = Object.entries(counts)
    .toSorted(([a, left], [b, right]) => right - left || a.localeCompare(b))
    .map(([name]) => name);
  return [...new Set([...used, ...DEFAULT_FREQUENT])].slice(0, SHOWN);
};

export const recordEmoji = (name: string) => {
  const current = uses.get();
  uses.set({ ...current, [name]: (current[name] ?? 0) + 1 });
};

export const useFrequentEmoji = (): readonly string[] =>
  rankEmoji(useStore(uses));
