import { describe, expect, test } from "bun:test";
import {
  type GrantState,
  grantState,
  scopesFor,
} from "../../src/providers/capability";

const google = (scope: string) => `https://www.googleapis.com/auth/${scope}`;

describe("calendar grant", () => {
  test("requests the narrow calendar scopes", () => {
    expect(scopesFor(["calendar"])).toEqual([
      "openid",
      "email",
      "profile",
      google("calendar.events"),
      google("calendar.calendarlist.readonly"),
      google("calendar.events.freebusy"),
    ]);
  });

  test.each<[readonly string[], GrantState]>([
    [
      [
        "calendar.events",
        "calendar.calendarlist.readonly",
        "calendar.events.freebusy",
      ],
      "granted",
    ],
    [["calendar.events", "calendar.readonly"], "granted"],
    [["calendar.events", "calendar.calendarlist.readonly"], "partial"],
    [["calendar.readonly"], "partial"],
    [["gmail.modify"], "missing"],
  ])("%p is %p", (scopes, expected) => {
    expect(grantState(scopes.map(google).join(" "), "calendar")).toBe(expected);
  });
});
