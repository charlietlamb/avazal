import type { ChatEmoji } from "@avazal/schema/chat";

const STANDARD: Readonly<Record<string, string>> = {
  "+1": "👍",
  thumbsup: "👍",
  "-1": "👎",
  thumbsdown: "👎",
  eyes: "👀",
  white_check_mark: "✅",
  heavy_check_mark: "✔️",
  x: "❌",
  raised_hands: "🙌",
  clap: "👏",
  pray: "🙏",
  wave: "👋",
  ok_hand: "👌",
  muscle: "💪",
  heart: "❤️",
  fire: "🔥",
  tada: "🎉",
  rocket: "🚀",
  sparkles: "✨",
  star: "⭐",
  zap: "⚡",
  bulb: "💡",
  memo: "📝",
  pushpin: "📌",
  calendar: "📅",
  chart_with_upwards_trend: "📈",
  moneybag: "💰",
  warning: "⚠️",
  rotating_light: "🚨",
  no_entry: "⛔",
  hourglass: "⌛",
  bug: "🐛",
  wrench: "🔧",
  hammer_and_wrench: "🛠️",
  lock: "🔒",
  key: "🔑",
  link: "🔗",
  mag: "🔍",
  thinking_face: "🤔",
  joy: "😂",
  smile: "😄",
  slightly_smiling_face: "🙂",
  sweat_smile: "😅",
  grimacing: "😬",
  sob: "😭",
  sunglasses: "😎",
  party_popper: "🎉",
  coffee: "☕",
  palm_tree: "🌴",
  bus: "🚌",
  face_with_thermometer: "🤒",
  art: "🎨",
  squirrel: "🐿️",
  speech_balloon: "💬",
  calling: "📲",
  headphones: "🎧",
  100: "💯",
};

const STANDARD_NAMES = Object.keys(STANDARD);

export const standardEmojiNames = (): readonly string[] => STANDARD_NAMES;

export const STANDARD_EMOJI: readonly string[] = [
  ...new Map(
    Object.entries(STANDARD)
      .toReversed()
      .map(([name, glyph]) => [glyph, name] as const)
  ).values(),
].toReversed();

export interface EmojiGlyph {
  readonly text: string | null;
  readonly url: string | null;
}

export type EmojiSet = ReadonlyMap<string, ChatEmoji>;

export const emojiSet = (emoji: readonly ChatEmoji[]): EmojiSet =>
  new Map(emoji.map((entry) => [entry.name, entry] as const));

const MAX_ALIAS_DEPTH = 4;

export const emojiGlyph = (
  name: string,
  custom: EmojiSet,
  depth = 0
): EmojiGlyph => {
  const entry = custom.get(name);
  if (entry?.url) {
    return { text: null, url: entry.url };
  }
  if (entry?.aliasFor && depth < MAX_ALIAS_DEPTH) {
    return emojiGlyph(entry.aliasFor, custom, depth + 1);
  }
  return { text: STANDARD[name] ?? `:${name}:`, url: null };
};

const SKIN_TONE_BASE = 0x1_f3_fb;
const FIRST_TONE = 2;
const VARIATION = /\ufe0f/g;

export const withSkinTone = (glyph: EmojiGlyph, tone: number | undefined) =>
  tone === undefined || glyph.text === null || glyph.text.startsWith(":")
    ? glyph
    : {
        ...glyph,
        text: `${glyph.text.replace(VARIATION, "")}${String.fromCodePoint(SKIN_TONE_BASE + tone - FIRST_TONE)}`,
      };

const SHORTCODE = /:([a-z0-9_+-]+):/g;

export const shortcodeText = (text: string) =>
  text.replace(SHORTCODE, (match, name: string) => STANDARD[name] ?? match);
