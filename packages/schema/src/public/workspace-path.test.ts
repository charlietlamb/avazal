import { describe, expect, test } from "bun:test";
import {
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
    expect(legacyWorkspaceHref("/settings/members")).toBe(
      "/w/settings/members"
    );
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
  });

  test("never moves auth, API, discovery, shares, dev pages or assets", () => {
    for (const path of [
      "/api/auth/oauth2/callback/slack",
      "/v1/chat/sidebar",
      "/mcp",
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

describe("workspace paths", () => {
  test("prefix and strip /w", () => {
    expect(workspacePath("/")).toBe("/w");
    expect(workspacePath("/chat?x=1")).toBe("/w/chat?x=1");
    expect(inWorkspace("/w")).toBe("/");
    expect(inWorkspace("/w/chat")).toBe("/chat");
    expect(inWorkspace("/chat")).toBe("/chat");
  });
});
