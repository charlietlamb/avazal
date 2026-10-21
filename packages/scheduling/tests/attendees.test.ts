import { describe, expect, test } from "bun:test";
import { splitAttendees } from "../src/domain/attendees";

describe("splitAttendees", () => {
  test("same-domain attendees are coworkers, the rest are external", () => {
    expect(
      splitAttendees(
        [
          "Cy@Example.com",
          "zed@other.test",
          "owner@example.com",
          "pat@gmail.com",
          " cy@example.com ",
          "not-an-address",
        ],
        ["owner@example.com"]
      )
    ).toEqual({
      coworkers: ["cy@example.com"],
      external: ["zed@other.test", "pat@gmail.com", "not-an-address"],
    });
  });

  test("a free-mail user has no coworkers", () => {
    expect(splitAttendees(["pat@gmail.com"], ["me@gmail.com"])).toEqual({
      coworkers: [],
      external: ["pat@gmail.com"],
    });
  });
});
