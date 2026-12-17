import { describe, expect, test } from "bun:test";
import {
  desktopWorkspaceHref,
  inWorkspace,
  legacyWorkspaceHref,
  workspacePath,
} from "./workspace-path";

describe("legacyWorkspaceHref", () => {
  test("moves every old Workspace root under /w and keeps the query", () => {
    expect(legacyWorkspaceHref("/inbox", "?thread=abc&tab=all")).toBe(
      "/w/inbox?thread=abc&tab=all"
    );
    expect(legacyWorkspaceHref("/chat")).toBe("/w/chat");
    expect(legacyWorkspaceHref("/settings/slack")).toBe("/w/settings/slack");
    expect(legacyWorkspaceHref("/accept-invite/inv_1")).toBe(
      "/w/accept-invite/inv_1"
    );
    expect(legacyWorkspaceHref("/agents", "?run=arun_1")).toBe(
      "/w/agents?run=arun_1"
    );
    expect(legacyWorkspaceHref("/chws_acme/v/canvas_F1")).toBe(
      "/w/chws_acme/v/canvas_F1"
    );
    expect(legacyWorkspaceHref("/w/v/canvas_F1")).toBe("/w/w/v/canvas_F1");
  });

  test("moves the old mail home only when it carries mail state", () => {
    expect(legacyWorkspaceHref("/", "?thread=t1")).toBe("/w?thread=t1");
    expect(legacyWorkspaceHref("/", "?compose=new")).toBe("/w?compose=new");
    expect(legacyWorkspaceHref("/")).toBeNull();
    expect(legacyWorkspaceHref("/", "?utm_source=x")).toBeNull();
    expect(legacyWorkspaceHref("/", "?error=state_mismatch")).toBeNull();
    expect(
      legacyWorkspaceHref("/", "?error=state_mismatch&thread=t1")
    ).toBeNull();
  });

  test("leaves the dashboard's settings pages with or without a trailing slash", () => {
    for (const path of [
      "/settings",
      "/settings/",
      "/settings/general/",
      "/settings/members",
      "/settings/people//",
      "/settings/api-keys",
      "/settings/data/",
      "/settings/profile/",
      "/settings/sessions/",
    ]) {
      expect(legacyWorkspaceHref(path)).toBeNull();
    }
    expect(legacyWorkspaceHref("/settings/organization/")).toBe(
      "/w/settings/organization/"
    );
  });

  test("sends retired Ledger Inbox links to chat and keeps old mail links", () => {
    expect(legacyWorkspaceHref("/inbox")).toBe("/w/chat");
    expect(legacyWorkspaceHref("/inbox", "", true)).toBeNull();
    expect(legacyWorkspaceHref("/inbox/", "?open=ask_1")).toBe("/w/chat");
    expect(legacyWorkspaceHref("/inbox/", "?open=ask_1", true)).toBeNull();
    expect(legacyWorkspaceHref("/inbox", "?open=ask_1&conversation=abc")).toBe(
      "/w/chat?conversation=abc"
    );
    expect(legacyWorkspaceHref("/inbox", "?tab=needs_reply")).toBe(
      "/w/inbox?tab=needs_reply"
    );
    expect(desktopWorkspaceHref("https://x.invalid/inbox")).toBe(
      "https://x.invalid/inbox"
    );
    expect(desktopWorkspaceHref("/inbox?thread=t1")).toBe("/w/inbox?thread=t1");
  });

  test("never moves auth, API, discovery, shares, dev pages or assets", () => {
    for (const path of [
      "/api/auth/oauth2/callback/slack",
      "/v1/chat/sidebar",
      "/mcp",
      "/workspace/mcp",
      "/workspace/v1/me.get",
      "/.well-known/oauth-authorization-server/api/auth",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-authorization-server/api/ledger/auth",
      "/api/ledger/auth/oauth2/authorize",
      "/api/ledger/v1/events",
      "/oauth/ledger",
      "/w/w/v/canvas_F1",
      "/settings/general",
      "/settings/people",
      "/settings/data",
      "/settings/sessions",
      "/oauth",
      "/desktop/sign-in",
      "/o/tsk_1",
      "/share/abc",
      "/dev/chat",
      "/dev/v/x",
      "/agents/claude.png",
      "/w/chat",
      "/w/chws_acme/v/canvas_F1",
      "/about",
      "/chatter",
    ]) {
      expect(legacyWorkspaceHref(path)).toBeNull();
    }
  });
});

describe("desktopWorkspaceHref", () => {
  test("opens the Workspace at its canonical path", () => {
    expect(desktopWorkspaceHref("/")).toBe("/w");
    expect(desktopWorkspaceHref("/?thread=t1#top")).toBe("/w?thread=t1#top");
    expect(desktopWorkspaceHref("/chat?conversation=c1")).toBe(
      "/w/chat?conversation=c1"
    );
    expect(desktopWorkspaceHref("/settings/slack#x")).toBe(
      "/w/settings/slack#x"
    );
    expect(desktopWorkspaceHref("/w/chat")).toBe("/w/chat");
    expect(desktopWorkspaceHref("/desktop/sign-in")).toBe("/desktop/sign-in");
    expect(desktopWorkspaceHref("/?error=state_mismatch&thread=t1")).toBe(
      "/?error=state_mismatch&thread=t1"
    );
  });

  test("keeps the Workspace settings the dashboard shares a path with under /w", () => {
    expect(desktopWorkspaceHref("/settings")).toBe("/w/settings");
    expect(desktopWorkspaceHref("/settings/profile?x=1#top")).toBe(
      "/w/settings/profile?x=1#top"
    );
    expect(desktopWorkspaceHref("/settings/members")).toBe(
      "/w/settings/members"
    );
    expect(desktopWorkspaceHref("/settings/api-keys/")).toBe(
      "/w/settings/api-keys/"
    );
    expect(desktopWorkspaceHref("/settings/general")).toBe("/settings/general");
  });
});

describe("workspace paths", () => {
  test("prefix and strip /w", () => {
    expect(workspacePath("/")).toBe("/w");
    expect(workspacePath("/chat?x=1")).toBe("/w/chat?x=1");
    expect(inWorkspace("/w")).toBe("/");
    expect(inWorkspace("/w/chat")).toBe("/chat");
    expect(inWorkspace("/chat")).toBe("/chat");
  });
});
