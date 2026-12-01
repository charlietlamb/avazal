import { describe, expect, test } from "bun:test";
import { canvasImageFileIds } from "../../src/canvas/canvas-images";

describe("canvasImageFileIds", () => {
  test("names only files the canvas shows as images, in either URL form", () => {
    const html = [
      '<img src="https://acme.slack.com/files/U01ABC/F0SHOWN/photo.png">',
      "<img alt='x' src='https://files.slack.com/files-pri/T01AB-F0PRIVATE/diagram.png'>",
      '<a href="https://acme.slack.com/files/U01ABC/F0LINKED/report.pdf">report</a>',
      '<img src="https://example.com/files/U01ABC/F0FOREIGN/x.png">',
      "<p>F0MENTIONED</p>",
    ].join("");
    expect([...canvasImageFileIds(html)].sort()).toEqual([
      "F0PRIVATE",
      "F0SHOWN",
    ]);
  });

  test("a canvas without images serves nothing", () => {
    expect(canvasImageFileIds("<h1>Plan</h1><p>No pictures</p>").size).toBe(0);
  });
});
