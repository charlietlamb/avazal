import { describe, expect, test } from "bun:test";
import {
  type GrantState,
  grantState,
  hasGmailSyncScope,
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
    ]);
  });

  test.each<[readonly string[], GrantState]>([
    [["calendar.events", "calendar.calendarlist.readonly"], "granted"],
    [["calendar.events", "calendar.readonly"], "granted"],
    [["calendar.calendarlist.readonly"], "partial"],
    [["calendar.readonly"], "partial"],
    [["gmail.modify"], "missing"],
  ])("%p is %p", (scopes, expected) => {
    expect(grantState(scopes.map(google).join(" "), "calendar")).toBe(expected);
  });
});

describe("Gmail sync scope", () => {
  test.each<[string, boolean]>([
    [google("gmail.modify"), true],
    ["https://mail.google.com/", true],
    [google("gmail.readonly"), false],
    ["openid https://www.googleapis.com/auth/userinfo.email", false],
  ])("%s is %s", (scope, expected) => {
    expect(hasGmailSyncScope(scope)).toBe(expected);
  });
});
