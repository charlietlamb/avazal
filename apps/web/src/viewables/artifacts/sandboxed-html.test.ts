import { describe, expect, test } from "bun:test";
import { ARTIFACT_PAGE_POLICY, sandboxedHtml } from "./sandboxed-html";

const META = `<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_PAGE_POLICY}">`;

describe("sandboxedHtml", () => {
  test("puts the policy first, after any doctype, so it governs the whole page", () => {
    expect(sandboxedHtml("<!DOCTYPE html><html><body>Hi</body></html>")).toBe(
      `<!DOCTYPE html>${META}<html><body>Hi</body></html>`
    );
    expect(sandboxedHtml("<p>Hi</p>")).toBe(`${META}<p>Hi</p>`);
  });

  test("the policy blocks every request and allows only inline code", () => {
    expect(ARTIFACT_PAGE_POLICY).toContain("default-src 'none'");
    expect(ARTIFACT_PAGE_POLICY).not.toContain("http");
    expect(ARTIFACT_PAGE_POLICY).not.toContain("'self'");
  });
});
