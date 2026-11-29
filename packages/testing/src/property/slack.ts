import { FastCheck } from "effect";

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const slackId = (...prefixes: readonly [string, ...string[]]) =>
  FastCheck.tuple(
    FastCheck.constantFrom(...prefixes),
    FastCheck.string({
      unit: FastCheck.constantFrom(...ID_CHARS),
      minLength: 8,
      maxLength: 10,
    })
  ).map(([prefix, body]) => `${prefix}${body}`);

export const teamId = slackId("T");
export const channelId = slackId("C", "G");
export const dmId = slackId("D");
export const userId = slackId("U", "W");
export const botId = slackId("B");

export const messageTs = FastCheck.tuple(
  FastCheck.integer({ min: 1_600_000_000, max: 1_900_000_000 }),
  FastCheck.integer({ min: 0, max: 999_999 })
).map(([seconds, micros]) => `${seconds}.${String(micros).padStart(6, "0")}`);

export const STANDARD_EMOJI = [
  "eyes",
  "robot_face",
  "+1",
  "-1",
  "white_check_mark",
  "heavy_check_mark",
  "raised_hands",
  "pray",
  "rocket",
  "100",
  "man-woman-girl-boy",
  "flag-gb",
] as const;

const SKIN_TONES = [2, 3, 4, 5, 6] as const;

const customEmoji = FastCheck.stringMatching(/^[a-z0-9][a-z0-9_+'-]{0,30}$/);

export const emojiName = FastCheck.oneof(
  FastCheck.constantFrom(...STANDARD_EMOJI),
  customEmoji,
  FastCheck.tuple(
    FastCheck.constantFrom(...STANDARD_EMOJI),
    FastCheck.constantFrom(...SKIN_TONES)
  ).map(([name, tone]) => `${name}::skin-tone-${tone}`)
);
