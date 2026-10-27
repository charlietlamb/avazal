export type ModKey = "⌘" | "Ctrl";

const GLYPHS: Record<string, string> = {
  backspace: "⌫",
  enter: "↵",
  escape: "Esc",
  shift: "⇧",
  tab: "Tab",
};

const SPOKEN: Record<string, string> = {
  backspace: "Backspace",
  enter: "Enter",
  tab: "Tab",
  escape: "Escape",
  shift: "Shift",
  ",": "Comma",
  "\\": "Backslash",
  "?": "Question mark",
};

const LETTER = /^[a-z]$/;

const chordParts = (chord: string) => {
  const parts = chord.split("+");
  const key = parts.at(-1) ?? "";
  const modifiers = parts
    .slice(0, -1)
    .filter(
      (modifier) => modifier !== "shift" || key.length > 1 || LETTER.test(key)
    );
  return [...modifiers, key];
};

export const chordGlyphs = (chord: string, mod: ModKey): readonly string[] =>
  chordParts(chord).map((part) =>
    part === "mod" ? mod : (GLYPHS[part] ?? part.toUpperCase())
  );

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
