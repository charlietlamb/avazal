import { describe, expect, test } from "bun:test";
import { siteHref } from "@/lib/site/demo-site";

describe("siteHref", () => {
  test("keeps the dashboard, its boards and its settings on the demo", () => {
    expect(siteHref("/?q=acme", ["__root__", "/"])).toBeNull();
    expect(
      siteHref("/chains/ENG-412", [
        "__root__",
        "/_dashboard",
        "/_dashboard/chains/$chainId",
      ])
    ).toBeNull();
    expect(
      siteHref("/settings/members", [
        "__root__",
        "/settings",
        "/settings/members",
      ])
    ).toBeNull();
  });

  test("sends every other route to the same path on www", () => {
    expect(siteHref("/w/chat?x=1", ["__root__", "/w", "/w/chat"])).toBe(
      "https://www.avazal.com/w/chat?x=1"
    );
    expect(siteHref("/oauth", ["__root__", "/oauth"])).toBe(
      "https://www.avazal.com/oauth"
    );
    expect(siteHref("/pricing", ["__root__", "/pricing"])).toBe(
      "https://www.avazal.com/pricing"
    );
    expect(siteHref("/missing", ["__root__"])).toBe(
      "https://www.avazal.com/missing"
    );
  });
});
