import { afterEach, describe, expect, test } from "bun:test";
import {
  isWorkspacePath,
  workRedirectResponse,
  workRedirectUrl,
} from "./work-redirect";

const settings = {
  enabled: true,
  site: "https://www.avazal.com",
  work: "https://work.avazal.com",
};

const redirectOf = (
  path: string,
  init: RequestInit = {},
  host = settings.site,
  overrides: Partial<typeof settings> = {}
) =>
  workRedirectUrl(new Request(`${host}${path}`, init), {
    ...settings,
    ...overrides,
  })?.href ?? null;

describe("workRedirectUrl", () => {
  test("keeps path and query on the work origin", () => {
    expect(redirectOf("/inbox?thread=abc&tab=all")).toBe(
      "https://work.avazal.com/inbox?thread=abc&tab=all"
    );
    expect(redirectOf("/settings/members")).toBe(
      "https://work.avazal.com/settings/members"
    );
    expect(redirectOf("/acme/v/doc_1")).toBe(
      "https://work.avazal.com/acme/v/doc_1"
    );
  });

  test("redirects GET and HEAD only", () => {
    expect(redirectOf("/chat", { method: "HEAD" })).not.toBeNull();
    expect(redirectOf("/chat", { method: "POST" })).toBeNull();
    expect(redirectOf("/chat", { method: "PUT" })).toBeNull();
  });

  test("does nothing while the flag is off", () => {
    expect(
      redirectOf("/inbox", {}, settings.site, { enabled: false })
    ).toBeNull();
  });

  test("never redirects from the work host or an unrelated host", () => {
    expect(redirectOf("/inbox", {}, settings.work)).toBeNull();
    expect(redirectOf("/inbox", {}, "http://localhost:3000")).toBeNull();
    expect(
      redirectOf("/inbox", {}, settings.site, { work: settings.site })
    ).toBeNull();
  });

  test("never redirects auth, oauth, mcp, callbacks, webhooks or shared links", () => {
    for (const path of [
      "/api/auth/sign-in/social",
      "/api/auth/oauth2/callback/google",
      "/api/webhooks/slack",
      "/api/v/1",
      "/v1/threads",
      "/mcp",
      "/mcp/server-card",
      "/.well-known/oauth-authorization-server",
      "/oauth?client_id=x",
      "/o/abc",
      "/share/token",
      "/desktop/connect",
      "/dev/chat",
    ]) {
      expect(redirectOf(path)).toBeNull();
    }
  });

  test("keeps marketing pages on the site host", () => {
    for (const path of [
      "/",
      "/about",
      "/pricing",
      "/contact",
      "/privacy",
      "/terms",
      "/download",
      "/developers",
      "/home",
      "/chats",
    ]) {
      expect(redirectOf(path)).toBeNull();
    }
  });
});

describe("isWorkspacePath", () => {
  test("matches whole path segments only", () => {
    expect(isWorkspacePath("/settings")).toBe(true);
    expect(isWorkspacePath("/settingsx")).toBe(false);
    expect(isWorkspacePath("/acme/v/doc_1/extra")).toBe(false);
  });
});

describe("workRedirectResponse", () => {
  afterEach(() => {
    delete process.env.WORK_REDIRECT;
  });

  test("answers 308 with the work location when the flag is on", () => {
    process.env.WORK_REDIRECT = "true";
    const response = workRedirectResponse(
      new Request("https://www.avazal.com/files?x=1")
    );
    expect(response?.status).toBe(308);
    expect(response?.headers.get("location")).toBe(
      "https://work.avazal.com/files?x=1"
    );
  });

  test("is off by default", () => {
    expect(
      workRedirectResponse(new Request("https://www.avazal.com/files"))
    ).toBeNull();
  });
});
