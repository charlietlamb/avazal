import { describe, expect, test } from "bun:test";
import {
  blockIndexes,
  remotelyChanged,
} from "@/documents/canvas/live/remote-blocks";

describe("remotelyChanged", () => {
  test("names only blocks that came from Slack", () => {
    expect(
      remotelyChanged({
        before: "One\n\nTwo\n\nThree",
        buffer: "One mine\n\nTwo\n\nThree",
        after: "One mine\n\nTwo\n\nThree from Slack",
      })
    ).toEqual(["Three from Slack"]);
  });

  test("ignores our own published edits", () => {
    expect(
      remotelyChanged({
        before: "One",
        buffer: "One mine",
        after: "One mine",
      })
    ).toEqual([]);
  });
});

describe("blockIndexes", () => {
  test("finds the blocks in the editor's text", () => {
    expect(blockIndexes("A\n\nB\n\nC", ["C", "A"])).toEqual([0, 2]);
  });
});
