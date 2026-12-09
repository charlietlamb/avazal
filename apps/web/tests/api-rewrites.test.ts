import { describe, expect, test } from "bun:test";
import { PRODUCT_ACTIVITY_PATH } from "@avazal/schema/analytics/product-activity";
import { apiRewrites } from "../scripts/api-rewrites";

const ORIGIN = "https://api.avazal.com";

const rewrite = (path: string) => {
  for (const { src, dest } of apiRewrites(ORIGIN)) {
    const match = new RegExp(src).exec(path);
    if (match) {
      return dest.replace("$1", match[1] ?? "");
    }
  }
};

describe("api rewrites", () => {
  test.each([
    ["/api/auth/get-session", `${ORIGIN}/api/auth/get-session`],
    ["/api", `${ORIGIN}/api/`],
    ["/v1/og/abc", `${ORIGIN}/v1/og/abc`],
    ["/api/ledgers", `${ORIGIN}/api/ledgers`],
    ["/workspace/mcp", `${ORIGIN}/workspace/mcp`],
    ["/workspace/v1/me.get", `${ORIGIN}/workspace/v1/me.get`],
  ])("sends %s to the Workspace API", (path, target) => {
    expect(rewrite(path)).toBe(target);
  });

  test.each([
    "/api/ledger/v1/members.list",
    "/api/ledger/auth/token",
    PRODUCT_ACTIVITY_PATH,
    "/w",
  ])("leaves %s on the web server", (path) => {
    expect(rewrite(path)).toBeUndefined();
  });
});
