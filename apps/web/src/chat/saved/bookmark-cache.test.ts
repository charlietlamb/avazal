import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Bookmark, BookmarkList } from "@avazal/schema/chat/surfaces";
import {
  bookmarkRequest,
  bookmarkTree,
  draftBookmark,
  patchBookmark,
  replaceBookmark,
  withBookmark,
  withoutBookmark,
} from "@/chat/saved/bookmark-cache";

const id = ExternalId.make;

const link = (value: string, parentId: string | null = null): Bookmark => ({
  id: id(value),
  kind: "link",
  title: value,
  url: `https://example.com/${value}`,
  emoji: null,
  iconUrl: null,
  parentId: parentId === null ? null : id(parentId),
});

const folder: Bookmark = { ...link("docs"), kind: "folder", url: null };

const list: BookmarkList = {
  bookmarks: [link("brief"), folder, link("spec", "docs")],
};

const titles = (next: BookmarkList) =>
  next.bookmarks.map((entry) => entry.title);

describe("bookmark cache", () => {
  test("adds a draft then swaps in the saved bookmark", () => {
    const draft = draftBookmark(id("pending:1"), {
      title: "Roadmap",
      url: "https://example.com/roadmap",
    });
    const added = withBookmark(list, draft);
    expect(titles(added)).toEqual(["brief", "docs", "spec", "Roadmap"]);
    const saved = replaceBookmark(added, id("pending:1"), link("Bk9"));
    expect(saved.bookmarks.at(-1)?.id).toBe(id("Bk9"));
  });

  test("patches only the given fields", () => {
    const next = patchBookmark(list, id("brief"), { title: "Pilot brief" });
    expect(next.bookmarks[0]).toEqual({
      ...link("brief"),
      title: "Pilot brief",
    });
  });

  test("removing a folder removes its children", () => {
    expect(titles(withoutBookmark(list, id("docs")))).toEqual(["brief"]);
    expect(titles(withoutBookmark(list, id("spec")))).toEqual([
      "brief",
      "docs",
    ]);
  });

  test("tree nests children under their folder", () => {
    expect(
      bookmarkTree(list).map((node) => [
        node.bookmark.title,
        node.children.map((child) => child.title),
      ])
    ).toEqual([
      ["brief", []],
      ["docs", ["spec"]],
    ]);
  });

  test("orphans with a missing folder stay at the top level", () => {
    expect(
      bookmarkTree({ bookmarks: [link("lost", "gone")] }).map(
        (node) => node.bookmark.title
      )
    ).toEqual(["lost"]);
  });
});

describe("bookmarkRequest", () => {
  test("adds https and falls back to the host for a title", () => {
    expect(bookmarkRequest("", "avazal.com/brief")).toEqual({
      title: "avazal.com",
      url: "https://avazal.com/brief",
    });
    expect(bookmarkRequest(" Pilot brief ", "http://x.io")).toEqual({
      title: "Pilot brief",
      url: "http://x.io",
    });
  });

  test("refuses empty and non-web links", () => {
    expect(bookmarkRequest("Bad", "")).toBeNull();
    expect(bookmarkRequest("Bad", "javascript:alert(1)")).toBeNull();
    expect(bookmarkRequest("Bad", "mailto:a@b.c")).toBeNull();
  });
});
