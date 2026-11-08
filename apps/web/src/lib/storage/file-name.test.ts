import { describe, expect, test } from "bun:test";
import {
  fileBadge,
  fileExtension,
  splitFileName,
} from "@/lib/storage/file-name";

describe("file names", () => {
  test("badges by a short uppercase extension", () => {
    expect(fileExtension("Q3 deck.final.pdf")).toBe("PDF");
    expect(fileExtension("archive.longext")).toBe("LONG");
    expect(fileExtension("README")).toBe("");
    expect(fileExtension(".env")).toBe("");
  });

  test("falls back to the provider file type when the name has no extension", () => {
    expect(fileBadge("notes.md", "text")).toBe("MD");
    expect(fileBadge("Snippet", "javascript")).toBe("javascript");
    expect(fileBadge("Snippet", null)).toBe("");
  });

  test("splits a stem from its full extension", () => {
    expect(splitFileName("Q3 deck.final.pdf")).toEqual({
      stem: "Q3 deck.final",
      extension: ".pdf",
    });
    expect(splitFileName(".env")).toEqual({ stem: ".env", extension: "" });
    expect(splitFileName("README")).toEqual({ stem: "README", extension: "" });
  });
});
