import { describe, expect, test } from "bun:test";
import { fileLinkAttributes } from "@/chat/file-links";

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
});
