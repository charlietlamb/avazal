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

  test("keeps every query param and leaves the hash for the browser to carry over", () => {
    expect(
      respond("/inbox?tab=needs_reply&thread=t1&thread=t2")?.headers.get(
        "location"
      )
    ).toBe(
      "https://www.avazal.com/w/inbox?tab=needs_reply&thread=t1&thread=t2"
    );
    expect(respond("/calendar#day")?.headers.get("location")).toBe(
      "https://www.avazal.com/w/calendar"
    );
  });

  test("redirects old Ledger Inbox links to chat without the retired selection", () => {
    const response = respond("/inbox?open=ask_1");
    expect(response?.status).toBe(308);
    expect(response?.headers.get("location")).toBe(
      "https://www.avazal.com/w/chat"
    );
  });

  test("leaves a sign-in error at / whatever else the query carries", () => {
    expect(respond("/?error=state_mismatch&thread=t1&tab=all")).toBeNull();
  });

  test("leaves writes and unmoved paths alone", () => {
    expect(respond("/chat", "POST")).toBeNull();
    expect(respond("/api/auth/get-session")).toBeNull();
    expect(respond("/w/chat")).toBeNull();
    expect(respond("/")).toBeNull();
  });
});
