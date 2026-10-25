import { Option, Schema } from "effect";
import {
  readStoredValue,
  storeValue,
  useStoredValue,
} from "@/lib/use-stored-value";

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

const Uses = Schema.parseJson(
  Schema.Record({ key: Schema.String, value: Schema.Number })
);
const decodeUses = Schema.decodeUnknownOption(Uses);

type EmojiUses = Readonly<Record<string, number>>;

const usesOf = (raw: string | null): EmojiUses =>
  raw === null ? {} : Option.getOrElse(decodeUses(raw), () => ({}));

export const rankEmoji = (uses: EmojiUses): readonly string[] => {
  const used = Object.entries(uses)
    .toSorted(([a, left], [b, right]) => right - left || a.localeCompare(b))
    .map(([name]) => name);
  return [...new Set([...used, ...DEFAULT_FREQUENT])].slice(0, SHOWN);
};

export const recordEmoji = (name: string) => {
  const uses = usesOf(readStoredValue(STORAGE_KEY));
  storeValue(
    STORAGE_KEY,
    JSON.stringify({ ...uses, [name]: (uses[name] ?? 0) + 1 })
  );
};

export function useFrequentEmoji(): readonly string[] {
  const { value } = useStoredValue(STORAGE_KEY, null);
  return rankEmoji(usesOf(value));
}
