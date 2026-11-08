import { describe, expect, test } from "bun:test";
import { fileLinkAttributes } from "@/chat/media/file-links";

describe("fileLinkAttributes", () => {
  test("opens a file in a new tab without a referrer", () => {
    expect(fileLinkAttributes("open", "a.png")).toEqual({
      rel: "noreferrer",
      target: "_blank",
    });
  });

  test("downloads a file under its own name", () => {
    expect(fileLinkAttributes("download", "report.pdf")).toEqual({
      download: "report.pdf",
    });
  });

  test("the desktop app downloads a file it would open in a tab", () => {
    expect(fileLinkAttributes("open", "a.png", true)).toEqual({
      download: "a.png",
    });
  });
});
