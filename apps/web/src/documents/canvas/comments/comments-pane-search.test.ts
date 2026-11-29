import { describe, expect, test } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type CommentsPane,
  commentsPaneOf,
  commentsParam,
} from "@/documents/canvas/comments/comments-pane-search";

const roundTrip = (pane: CommentsPane) =>
  commentsPaneOf({ comments: commentsParam(pane) });

describe("comments pane search", () => {
  test("every view survives the URL", () => {
    const panes: CommentsPane[] = [
      { view: "all" },
      { view: "new", block: "Seats: forty a month." },
      { view: "thread", threadId: "1700000000.000100" as ExternalId },
    ];
    expect(panes.map(roundTrip)).toEqual(panes);
  });

  test("closed and unknown values read as no pane", () => {
    expect(commentsParam(null)).toBeUndefined();
    expect(
      ["", "new:", "thread:", "other", 3].map((comments) =>
        commentsPaneOf({ comments })
      )
    ).toEqual([null, null, null, null, null]);
  });
});
