import { standardEmojiNames, standardGlyph } from "@/chat/emoji/emoji";
import { categories } from "./emoji-categories.json";

export const EMOJI_CATEGORIES = categories;
const STANDARD_EMOJI: readonly string[] = categories.flatMap(
  (category) => category.names
);

const searchText = (value: string) =>
  value
    .toLowerCase()
    .replaceAll(/[:_\s-]+/g, " ")
    .trim();
const aliases = new Map<string, string>();
for (const name of standardEmojiNames()) {
  const glyph = standardGlyph(name) ?? "";
  aliases.set(glyph, `${aliases.get(glyph) ?? ""} ${searchText(name)}`);
}

const searchableEmoji = STANDARD_EMOJI.map((name) => ({
  name,
  terms: aliases.get(standardGlyph(name) ?? "") ?? "",
}));

export const searchEmojiNames = (query: string): readonly string[] => {
  const words = searchText(query).split(" ");
  const matches: string[] = [];
  for (const { name, terms } of searchableEmoji) {
    if (words.every((word) => terms.includes(word))) {
      matches.push(name);
    }
  }
  return matches;
};
