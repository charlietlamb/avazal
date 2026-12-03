import source from "emoji-datasource/emoji.json";
import cldr from "emojibase-data/en/data.json";

const glyph = (unified: string) =>
  String.fromCodePoint(
    ...unified.split("-").map((point) => Number.parseInt(point, 16))
  );
const groups = [
  ["people", "Smileys & people", ["Smileys & Emotion", "People & Body"]],
  ["nature", "Animals & nature", ["Animals & Nature"]],
  ["food", "Food & drink", ["Food & Drink"]],
  ["travel", "Travel & places", ["Travel & Places"]],
  ["activity", "Activities", ["Activities"]],
  ["objects", "Objects", ["Objects"]],
  ["symbols", "Symbols", ["Symbols"]],
  ["flags", "Flags", ["Flags"]],
] as const;
const entries = source.toSorted((a, b) => a.sort_order - b.sort_order);
const glyphs = Object.fromEntries(
  entries.flatMap((entry) =>
    entry.short_names.map((name) => [name, glyph(entry.unified)])
  )
);
Object.assign(glyphs, {
  party_popper: glyphs.tada,
  squirrel: "🐿️",
});
const tones = Object.fromEntries(
  entries.flatMap((entry) => {
    if (!entry.skin_variations) {
      return [];
    }
    const variants = Object.fromEntries(
      Object.entries(entry.skin_variations).flatMap(([key, value]) => {
        const points = key.split("-");
        if (!points.every((point) => point === points[0])) {
          return [];
        }
        return [
          [
            Number.parseInt(points[0] ?? "", 16) - 0x1_f3_fb + 2,
            glyph(value.unified),
          ],
        ];
      })
    );
    return [[glyph(entry.unified), variants]];
  })
);
const categories = groups.map(([name, label, categories]) => ({
  name,
  label,
  names: entries
    .filter((entry) =>
      categories.some((category) => category === entry.category)
    )
    .map((entry) => entry.short_name),
}));
const VARIATION_SELECTOR = /-?FE0F/g;
const NON_WORD = /[^\p{L}\p{N}]+/u;
const bareHex = (hexcode: string) => hexcode.replaceAll(VARIATION_SELECTOR, "");
const cldrWords = new Map(
  cldr.map((entry) => [
    bareHex(entry.hexcode),
    `${entry.label} ${entry.tags?.join(" ") ?? ""}`,
  ])
);
const keywords = Object.fromEntries(
  entries.flatMap((entry) => {
    const words = cldrWords.get(bareHex(entry.unified));
    if (words === undefined) {
      return [];
    }
    const unique = new Set(words.toLowerCase().split(NON_WORD));
    unique.delete("");
    return [[entry.short_name, [...unique].join(" ")]];
  })
);
const writeJson = (path: string, value: unknown) =>
  Bun.write(
    new URL(path, import.meta.url),
    `${JSON.stringify(value, null, 2)}\n`
  );
await writeJson(
  "../../../packages/schema/src/chat/messages/emoji-catalog.json",
  {
    glyphs,
    tones,
  }
);
await writeJson("../src/chat/emoji/emoji-categories.json", { categories });
await writeJson("../src/chat/emoji/emoji-keywords.json", keywords);
