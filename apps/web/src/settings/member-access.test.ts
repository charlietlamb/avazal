import { describe, expect, test } from "bun:test";
import { memberAccess } from "@/settings/member-access";

const target = (role: "owner" | "admin" | "member", userId = "u_other") => ({
  role,
  userId,
});

describe("memberAccess", () => {
  test("nobody manages their own membership here", () => {
    expect(
      memberAccess({
        me: "u_me",
        myRole: "owner",
        target: target("owner", "u_me"),
      })
    ).toEqual({ canRemove: false, roleOptions: [] });
  });

  test("members can't change anyone", () => {
    expect(
      memberAccess({ me: "u_me", myRole: "member", target: target("member") })
    ).toEqual({ canRemove: false, roleOptions: [] });
  });

  test("admins manage members and admins but not owners", () => {
    expect(
      memberAccess({ me: "u_me", myRole: "admin", target: target("member") })
    ).toEqual({ canRemove: true, roleOptions: ["admin", "member"] });
    expect(
      memberAccess({ me: "u_me", myRole: "admin", target: target("owner") })
    ).toEqual({ canRemove: false, roleOptions: [] });
  });

  test("owners can hand out every role", () => {
    expect(
      memberAccess({ me: "u_me", myRole: "owner", target: target("admin") })
    ).toEqual({ canRemove: true, roleOptions: ["owner", "admin", "member"] });
  });
});
