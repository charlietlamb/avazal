import { describe, expect, test } from "bun:test";
import { playerKey } from "@avazal/ui/lib/media/video-player-keys";

const press = (key: string, modifiers: Partial<KeyboardEvent> = {}) => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...modifiers,
});

describe("playerKey", () => {
  test("maps Slack-style keys on the focused player", () => {
    expect(
      [
        " ",
        "k",
        "K",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "m",
        "f",
        "x",
      ].map((key) => playerKey(press(key), "player"))
    ).toEqual([
      "toggle",
      "toggle",
      "toggle",
      "back",
      "forward",
      "louder",
      "quieter",
      "mute",
      "expand",
      null,
    ]);
  });

  test("leaves Space to focused buttons and arrows to focused sliders", () => {
    expect([
      playerKey(press(" "), "button"),
      playerKey(press("k"), "button"),
      playerKey(press("ArrowLeft"), "slider"),
      playerKey(press("ArrowUp"), "slider"),
      playerKey(press("m"), "slider"),
    ]).toEqual([null, "toggle", null, null, "mute"]);
  });

  test("ignores chords so app shortcuts keep working", () => {
    expect([
      playerKey(press("k", { metaKey: true }), "player"),
      playerKey(press("f", { ctrlKey: true }), "player"),
      playerKey(press("ArrowLeft", { altKey: true }), "player"),
    ]).toEqual([null, null, null]);
  });
});
