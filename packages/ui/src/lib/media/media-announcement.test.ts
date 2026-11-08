import { describe, expect, test } from "bun:test";
import { announcement } from "@avazal/ui/lib/media/media-announcement";
import { IDLE_MEDIA } from "@avazal/ui/lib/media/media-store";

describe("announcement", () => {
  test("says play, pause, mute, speed and seeks once each", () => {
    const playing = { ...IDLE_MEDIA, paused: false, started: true };
    expect([
      announcement(IDLE_MEDIA, playing),
      announcement(playing, { ...playing, paused: true }),
      announcement(playing, { ...playing, muted: true }),
      announcement({ ...playing, muted: true }, playing),
      announcement(playing, { ...playing, rate: 1.5 }),
      announcement(
        { ...playing, seeking: true },
        { ...playing, currentTime: 42 }
      ),
      announcement(playing, { ...playing, currentTime: 3 }),
    ]).toEqual([
      "Playing",
      "Paused",
      "Muted",
      "Unmuted",
      "Speed 1.5×",
      "Seeked to 0:42",
      null,
    ]);
  });
});
