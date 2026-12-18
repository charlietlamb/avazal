import { expect, test } from "bun:test";
import { negotiatePublicMarkdown } from "./public-markdown";

const fetchPage = (method: string, accept: string, status = 404) =>
  negotiatePublicMarkdown(
    new Request("https://www.avazal.com/missing", {
      method,
      headers: { Accept: accept },
    }),
    "/missing",
    (request) =>
      Promise.resolve(
        request.headers.get("accept")?.includes("text/html")
          ? new Response(method === "HEAD" ? null : "<h1>Missing</h1>", {
              status,
              headers: { "Content-Type": "text/html" },
            })
          : Response.json({ error: "Only HTML is supported" }, { status: 406 })
      )
  );

test.each([
  "GET",
  "HEAD",
])("serves a Markdown 404 for a Markdown-only %s", async (method) => {
  const response = await fetchPage(method, "text/markdown");
  expect(response.status).toBe(404);
  expect(response.headers.get("content-type")).toBe(
    "text/markdown; charset=utf-8"
  );
  expect(response.headers.get("vary")).toBe("Accept");
  const body = await response.text();
  if (method === "HEAD") {
    expect(body).toBe("");
  } else {
    expect(body).toStartWith("# Page not found");
  }
});

test("preserves HTML 404s and real 406s", async () => {
  const html = await fetchPage("GET", "text/html, text/markdown;q=0.5");
  expect(html.status).toBe(404);
  expect(html.headers.get("vary")).toBe("Accept");
  expect(await html.text()).toBe("<h1>Missing</h1>");
  expect((await fetchPage("GET", "text/markdown", 200)).status).toBe(406);
  expect((await fetchPage("GET", "application/json")).status).toBe(406);
});

test.each([
  ["/about", "# About Avazal"],
  ["/contact", "mailto:hello@avazal.com"],
  ["/developers", "https://docs.avazal.com/connect-mcp"],
  ["/auth", "own deployment's public MCP/API origin"],
  ["/pricing", "## Request access"],
  ["/download", "About This Mac"],
  ["/privacy", "full privacy policy"],
  ["/terms", "full Terms of Service"],
])("serves explicit and negotiated Markdown for %s", async (path, content) => {
  const unexpectedRender = () => {
    throw new Error("Expected a public Markdown page");
  };
  for (const [url, accept] of [
    [path, "text/markdown"],
    [`${path}.md`, "text/html"],
  ]) {
    const response = await negotiatePublicMarkdown(
      new Request(`https://www.avazal.com${url}`, {
        headers: { Accept: accept },
      }),
      url,
      unexpectedRender
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8"
    );
    expect(await response.text()).toContain(content);
  }
});
