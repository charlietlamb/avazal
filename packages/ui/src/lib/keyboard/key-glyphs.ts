export type ModKey = "⌘" | "Ctrl";

const GLYPHS: Record<string, string> = {
  backspace: "⌫",
  click: "Click",
  enter: "↵",
  escape: "Esc",
  shift: "⇧",
  tab: "Tab",
  ctrl: "⌃",
  space: "Space",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

const SPOKEN: Record<string, string> = {
  backspace: "Backspace",
  click: "Click",
  enter: "Enter",
  tab: "Tab",
  escape: "Escape",
  shift: "Shift",
  ctrl: "Control",
  alt: "Option",
  space: "Space",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  ",": "Comma",
  "\\": "Backslash",
  "?": "Question mark",
};

const LETTER = /^[a-z0-9[\]]$/;

const MODIFIER_ORDER = ["ctrl", "alt", "shift", "mod"];

const chordParts = (chord: string) => {
  const parts = chord.split("+");
  const key = parts.at(-1) ?? "";
  const modifiers = parts
    .slice(0, -1)
    .filter(
      (modifier) => modifier !== "shift" || key.length > 1 || LETTER.test(key)
    )
    .toSorted((a, b) => MODIFIER_ORDER.indexOf(a) - MODIFIER_ORDER.indexOf(b));
  return [...modifiers, key];
};

const glyphOf = (part: string, mod: ModKey) => {
  if (part === "mod") {
    return mod;
  }
  if (part === "alt") {
    return mod === "⌘" ? "⌥" : "Alt";
  }
  return GLYPHS[part] ?? part.toUpperCase();
};

export const chordGlyphs = (chord: string, mod: ModKey): readonly string[] =>
  chordParts(chord).map((part) => glyphOf(part, mod));

const chordGlyph = (chord: string, mod: ModKey) =>
  chordGlyphs(chord, mod).join(mod === "⌘" ? "" : " ");

export const keyGlyphs = (keys: string, mod: ModKey): readonly string[] =>
  keys.split(" ").map((chord) => chordGlyph(chord, mod));

const chordSpeech = (chord: string, mod: ModKey) =>
  chordParts(chord)
    .map((part) => {
      if (part === "mod") {
        return mod === "⌘" ? "Command" : "Control";
      }
      return SPOKEN[part] ?? part.toUpperCase();
    })
    .join(" ");

export const keySpeech = (keys: string, mod: ModKey) =>
  keys
    .split(" ")
    .map((chord) => chordSpeech(chord, mod))
    .join(" then ");
