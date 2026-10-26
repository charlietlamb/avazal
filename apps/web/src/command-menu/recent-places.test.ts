import { describe, expect, test } from "bun:test";
import {
  MAX_RECENT_PLACES,
  type RecentPlace,
  withRecentPlace,
} from "@/command-menu/recent-places";

const thread = (id: string): RecentPlace => ({
  id,
  subject: `Subject ${id}`,
  from: "Maya Chen",
  fromEmail: "maya@example.com",
});

describe("withRecentPlace", () => {
  test("moves a revisited place to the front and keeps the last five", () => {
    const places = ["a", "b", "c", "d", "e"].map(thread);
    expect(
      [
        withRecentPlace(places, thread("c")),
        withRecentPlace(places, thread("f")),
      ].map((list) => list.map((place) => place.id))
    ).toEqual([
      ["c", "a", "b", "d", "e"],
      ["f", "a", "b", "c", "d"],
    ]);
    expect(withRecentPlace(places, thread("f"))).toHaveLength(
      MAX_RECENT_PLACES
    );
  });

  test("keeps the same list when the newest place is shown again", () => {
    const places = [thread("a"), thread("b")];
    expect(withRecentPlace(places, thread("a"))).toBe(places);
  });
});
