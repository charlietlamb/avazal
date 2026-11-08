import { expect, test } from "bun:test";
import { nextEmojiIndex } from "@/components/chat/emoji/emoji-grid-nav";

test("down and up keep the column across a short section", () => {
  const sizes = [4, 20];
  expect(nextEmojiIndex(sizes, 2, "ArrowDown")).toBe(6);
  expect(nextEmojiIndex(sizes, 6, "ArrowUp")).toBe(2);
  expect(nextEmojiIndex(sizes, 10, "ArrowUp")).toBe(3);
});

test("down into a shorter row lands on its last emoji", () => {
  expect(nextEmojiIndex([20], 13, "ArrowDown")).toBe(19);
});

test("the first and last rows clamp to the ends", () => {
  expect(nextEmojiIndex([20], 3, "ArrowUp")).toBe(0);
  expect(nextEmojiIndex([20], 19, "ArrowDown")).toBe(19);
});

test("left, right, Home and End move through every emoji in order", () => {
  const sizes = [4, 20];
  expect(nextEmojiIndex(sizes, 3, "ArrowRight")).toBe(4);
  expect(nextEmojiIndex(sizes, 0, "ArrowLeft")).toBe(0);
  expect(nextEmojiIndex(sizes, 9, "Home")).toBe(0);
  expect(nextEmojiIndex(sizes, 9, "End")).toBe(23);
  expect(nextEmojiIndex(sizes, 9, "Enter")).toBeNull();
});
