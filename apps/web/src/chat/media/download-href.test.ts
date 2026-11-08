import { describe, expect, test } from "bun:test";
import { downloadHref } from "@/chat/media/download-href";

describe("downloadHref", () => {
  test("asks the file route for an attachment", () => {
    expect([
      downloadHref("/v1/chat/workspaces/w/files/F1?variant=full"),
      downloadHref("/dev/video/landscape.mp4"),
    ]).toEqual([
      "/v1/chat/workspaces/w/files/F1?variant=full&download=1",
      "/dev/video/landscape.mp4?download=1",
    ]);
  });
});
