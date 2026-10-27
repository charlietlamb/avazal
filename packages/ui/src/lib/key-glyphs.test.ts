import { describe, expect, test } from "bun:test";
import { chordGlyphs, keyGlyphs, keySpeech } from "./key-glyphs";

describe("keyGlyphs", () => {
  test("renders chords and sequences with the Apple command key", () => {
    expect(
      [
        "mod+k",
        "g w",
        "shift+?",
        "mod+enter",
        "escape",
        "shift+u",
        "shift+mod+enter",
      ].map((keys) => keyGlyphs(keys, "⌘"))
    ).toEqual([["⌘K"], ["G", "W"], ["?"], ["⌘↵"], ["Esc"], ["⇧U"], ["⇧⌘↵"]]);
  });

  test("renders Ctrl on other platforms", () => {
    expect(
      ["mod+k", "mod+enter", "mod+\\"].map((keys) => keyGlyphs(keys, "Ctrl"))
    ).toEqual([["Ctrl K"], ["Ctrl ↵"], ["Ctrl \\"]]);
  });
});

describe("keySpeech", () => {
  test("names every key for screen readers", () => {
    expect([
      keySpeech("mod+k", "⌘"),
      keySpeech("mod+enter", "Ctrl"),
      keySpeech("g w", "⌘"),
      keySpeech("shift+?", "⌘"),
      keySpeech("shift+i", "Ctrl"),
    ]).toEqual([
      "Command K",
      "Control Enter",
      "G then W",
      "Question mark",
      "Shift I",
    ]);
  });
});

describe("chordGlyphs", () => {
  test("keeps each key of a chord as its own glyph", () => {
    expect([
      chordGlyphs("mod+enter", "⌘"),
      chordGlyphs("mod+backspace", "Ctrl"),
      chordGlyphs("escape", "⌘"),
      chordGlyphs("s", "⌘"),
    ]).toEqual([["⌘", "↵"], ["Ctrl", "⌫"], ["Esc"], ["S"]]);
  });
});
