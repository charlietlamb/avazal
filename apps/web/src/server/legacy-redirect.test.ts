import { describe, expect, test } from "bun:test";
import { legacyRedirectResponse } from "./legacy-redirect";

const respond = (path: string, method = "GET") =>
  legacyRedirectResponse(
    new Request(`https://www.avazal.com${path}`, { method })
  );

describe("legacyRedirectResponse", () => {
  test("308s old Workspace paths to /w on the same origin", () => {
    const response = respond("/settings/notifications?x=1");
    expect(response?.status).toBe(308);
    expect(response?.headers.get("location")).toBe(
      "https://www.avazal.com/w/settings/notifications?x=1"
    );
    expect(respond("/chat", "HEAD")?.status).toBe(308);
  });

  test("leaves writes and unmoved paths alone", () => {
    expect(respond("/chat", "POST")).toBeNull();
    expect(respond("/api/auth/get-session")).toBeNull();
    expect(respond("/w/chat")).toBeNull();
    expect(respond("/")).toBeNull();
  });
});
