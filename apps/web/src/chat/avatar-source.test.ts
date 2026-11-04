import { describe, expect, test } from "bun:test";
import { avatarSource } from "./avatar-source";

const url = (width: number) =>
  `https://avatars.slack-edge.com/2026-10-23/1239_ba81f5ce_${width}.png`;

const uploaded = {
  avatarUrl: url(192),
  avatarImages: [1024, 72, 512, 192].map((width) => ({
    url: url(width),
    width,
  })),
};

describe("avatarSource", () => {
  test.each([
    [16, 72],
    [36, 72],
    [72, 192],
    [96, 192],
    [203, 512],
    [340, 1024],
    [450, 1024],
  ])("a %ipx avatar loads the %ipx image", (width, expected) => {
    expect(avatarSource(uploaded, width)).toBe(url(expected));
  });

  test("a photo without a large size uses the largest it has", () => {
    expect(
      avatarSource(
        { ...uploaded, avatarImages: uploaded.avatarImages.slice(1, 3) },
        340
      )
    ).toBe(url(512));
  });

  test("a member stored before sizes falls back to its one url", () => {
    expect(avatarSource({ avatarUrl: url(192), avatarImages: [] }, 340)).toBe(
      url(192)
    );
    expect(avatarSource({ avatarUrl: null, avatarImages: [] }, 340)).toBeNull();
  });
});
