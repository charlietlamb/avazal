import { standardEmojiNames, standardGlyph } from "@/chat/emoji/emoji";
import { categories } from "./emoji-categories.json";
import keywordsJson from "./emoji-keywords.json";

export const EMOJI_CATEGORIES = categories;
const STANDARD_EMOJI: readonly string[] = categories.flatMap(
  (category) => category.names
);
const KEYWORDS: Readonly<Record<string, string>> = keywordsJson;

const searchText = (value: string) =>
  value
    .toLowerCase()
    .replaceAll(/[:_\s-]+/g, " ")
    .trim();
const aliases = new Map<string, string[]>();
for (const name of standardEmojiNames()) {
  const glyph = standardGlyph(name) ?? "";
  aliases.set(glyph, [...(aliases.get(glyph) ?? []), searchText(name)]);
}

const searchableEmoji = STANDARD_EMOJI.map((name) => {
  const names = aliases.get(standardGlyph(name) ?? "") ?? [];
  return {
    name,
    names,
    terms: ` ${names.join(" ")}`,
    keywords: ` ${KEYWORDS[name] ?? ""}`,
  };
});

const matchRank = (
  { names, terms, keywords }: (typeof searchableEmoji)[number],
  query: string,
  words: readonly string[]
) => {
  if (names.includes(query)) {
    return 0;
  }
  if (words.every((word) => terms.includes(` ${word}`))) {
    return 1;
  }
  if (
    words.every(
      (word) => terms.includes(` ${word}`) || keywords.includes(` ${word}`)
    )
  ) {
    return 2;
  }
  if (words.every((word) => terms.includes(word))) {
    return 3;
  }
  return null;
};

export const searchEmojiNames = (query: string): readonly string[] => {
  const text = searchText(query);
  const words = text.split(" ");
  const tiers: string[][] = [[], [], [], []];
  for (const emoji of searchableEmoji) {
    const rank = matchRank(emoji, text, words);
    if (rank !== null) {
      tiers[rank]?.push(emoji.name);
    }
  }
  return tiers.flat();
};
