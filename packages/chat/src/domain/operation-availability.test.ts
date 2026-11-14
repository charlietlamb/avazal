import { describe, expect, test } from "bun:test";
import { operationsOf } from "./operation-availability";

const connected = { provider: "slack", status: "active" } as const;

describe("account operation availability", () => {
  test("uses actual grants without requiring a browser for OAuth", () => {
    const operations = operationsOf({
      ...connected,
      scope: "chat:write,users:read groups:write",
    });
    expect(operations.schedule).toEqual({
      _tag: "Available",
      transport: "oauth",
    });
    expect(operations.invite).toEqual({
      _tag: "Available",
      transport: "oauth",
    });
    expect(operations.drafts).toEqual({ _tag: "SessionRequired" });
    expect(operations.appAction).toEqual({ _tag: "Unsupported" });
  });

  test("does not grant an operation from a similar scope name", () => {
    expect(
      operationsOf({ ...connected, scope: "chat:write.customize" }).schedule
    ).toEqual({ _tag: "MissingScope", scopes: ["chat:write"] });
  });

  test("does not share grants between accounts", () => {
    operationsOf({ ...connected, scope: "chat:write" });
    expect(operationsOf({ ...connected, scope: "" }).schedule._tag).toBe(
      "MissingScope"
    );
  });

  test("fails closed when grants are unknown or account is revoked", () => {
    for (const account of [
      { ...connected, scope: null },
      { ...connected, scope: "chat:write", status: "revoked" as const },
    ]) {
      expect(operationsOf(account).schedule._tag).toBe("Unavailable");
    }
  });

  test("requires the exact scopes for implemented profile and group operations", () => {
    const operations = operationsOf({
      ...connected,
      scope: "users.profile:write usergroups:write",
    });
    expect(operations.profilePhoto).toEqual({
      _tag: "Available",
      transport: "oauth",
    });
    expect(
      operationsOf({ ...connected, scope: "users:write" }).profilePhoto
    ).toEqual({ _tag: "MissingScope", scopes: ["users.profile:write"] });
    expect(operations.usergroups).toEqual({
      _tag: "MissingScope",
      scopes: ["usergroups:read"],
    });
  });

  test("checks invitation grants against channel kind", () => {
    expect(
      operationsOf({
        ...connected,
        scope: "channels:write",
        inviteKind: "private",
      }).invite
    ).toEqual({ _tag: "MissingScope", scopes: ["groups:write"] });
    expect(
      operationsOf({
        ...connected,
        scope: "groups:write.invites",
        inviteKind: "private",
      }).invite._tag
    ).toBe("Available");
    expect(
      operationsOf({ ...connected, scope: "mpim:write", inviteKind: "group" })
        .invite._tag
    ).toBe("Unsupported");
  });
  test("keeps simulated execution only in sandbox", () => {
    expect(
      operationsOf({ provider: "sandbox", status: "active", scope: null })
        .appAction
    ).toEqual({ _tag: "Available", transport: "local" });
    expect(
      operationsOf({ provider: "teams", status: "active", scope: null })
        .appAction
    ).toEqual({ _tag: "Unsupported" });
  });

  test("tells members why admin-only channel settings stay in Slack", () => {
    const member = operationsOf({ ...connected, scope: "chat:write" });
    expect(member.deleteChannel).toEqual({
      _tag: "Forbidden",
      reason: "Only admins can delete channels",
    });
    expect(member.postingPermissions._tag).toBe("Forbidden");
    expect(member.makePrivate).toEqual({ _tag: "SessionRequired" });
    expect(member.channelAutomations).toEqual({ _tag: "SessionRequired" });
  });

  test("lets admins reach admin settings and stops guests making channels private", () => {
    const admin = operationsOf({ ...connected, scope: "", role: "admin" });
    expect(admin.deleteChannel).toEqual({ _tag: "Unsupported" });
    const guest = operationsOf({ ...connected, scope: "", role: "guest" });
    expect(guest.makePrivate._tag).toBe("Forbidden");
  });
});
