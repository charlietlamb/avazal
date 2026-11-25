import { expect, test } from "bun:test";
import { freePath } from "./downloads";

test("keeps the file's own name when it is free", () => {
  expect(freePath("/dl", "image.png", () => false)).toBe("/dl/image.png");
});

test("numbers the copy when the name is taken", () => {
  const taken = new Set(["/dl/image.png", "/dl/image (1).png"]);
  expect(freePath("/dl", "image.png", (path) => taken.has(path))).toBe(
    "/dl/image (2).png"
  );
});

test("never leaves the downloads folder", () => {
  expect(freePath("/dl", "../../etc/passwd", () => false)).toBe("/dl/passwd");
});
