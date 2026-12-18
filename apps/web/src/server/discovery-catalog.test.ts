import { expect, test } from "bun:test";
import { ok } from "node:assert/strict";
import { discoveryCatalogResponse } from "./discovery-catalog";

const SCHEMA_MAP = /^schemamap: (\S+)$/im;
const FEED_URL = /<loc>([^<]+)<\/loc>/;

const request = (path: string, method = "GET") =>
  new Request(`https://www.avazal.com${path}`, { method });

test.each([
  ["/.well-known/ard.json", "application/json"],
  ["/.well-known/ai-catalog.json", "application/ai-catalog+json"],
  [
    "/.well-known/api-catalog",
    'application/linkset+json;profile="https://www.rfc-editor.org/info/rfc9727"',
  ],
  ["/.well-known/mcp/server-card.json", "application/mcp-server-card+json"],
  [
    "/.well-known/mcp/docs-server-card.json",
    "application/mcp-server-card+json",
  ],
  ["/workspace/mcp/server-card", "application/mcp-server-card+json"],
])("serves %s with %s on GET and HEAD", async (path, contentType) => {
  const get = discoveryCatalogResponse(request(path));
  const head = discoveryCatalogResponse(request(path, "HEAD"));

  expect(get?.status).toBe(200);
  expect(get?.headers.get("content-type")).toBe(contentType);
  expect(await get?.json()).toBeObject();
  expect(head?.status).toBe(200);
  expect(head?.headers.get("content-type")).toBe(contentType);
  expect(await head?.text()).toBe("");
});

test("serves one catalog for both discovery standards", async () => {
  const ard = discoveryCatalogResponse(request("/.well-known/ard.json"));
  const aiCatalog = discoveryCatalogResponse(
    request("/.well-known/ai-catalog.json")
  );

  expect(await ard?.text()).toBe(await aiCatalog?.text());
});

test("advertises Avazal's published workspace and documentation endpoints", async () => {
  const ard = discoveryCatalogResponse(request("/.well-known/ard.json"));
  const catalog = discoveryCatalogResponse(request("/.well-known/api-catalog"));
  const card = discoveryCatalogResponse(
    request("/.well-known/mcp/server-card.json")
  );

  ok(ard && catalog && card);
  const { entries } = await ard.json();
  const { linkset } = await catalog.json();
  const { remotes, websiteUrl } = await card.json();

  expect(entries.map(({ url }: { url: string }) => url)).toEqual([
    "https://www.avazal.com/.well-known/mcp/server-card.json",
    "https://www.avazal.com/.well-known/mcp/docs-server-card.json",
    "https://api.avazal.com/workspace/v1/openapi.json",
  ]);
  for (const { identifier, trustManifest } of entries) {
    expect(trustManifest.identityType).toBe("https");
    expect(new URL(trustManifest.identity).hostname).toBe(
      identifier.split(":")[2]
    );
  }
  expect(linkset[0].item[0].href).toBe(entries[2].url);
  expect(linkset[1]["service-doc"][0].href).toBe(
    "https://api.avazal.com/workspace/v1/docs"
  );
  expect(websiteUrl).toBe("https://docs.avazal.com/connect-mcp");
  expect(entries[0].capabilities).toEqual(["whoami", "search", "read"]);
  const docsCard = discoveryCatalogResponse(new Request(entries[1].url));
  ok(docsCard);
  expect((await docsCard.json()).remotes).toEqual([
    { type: "streamable-http", url: "https://docs.avazal.com/mcp" },
  ]);
  expect(remotes).toEqual([
    { type: "streamable-http", url: "https://api.avazal.com/workspace/mcp" },
  ]);
});

test("serves the canonical API card at the legacy web path", async () => {
  const card = discoveryCatalogResponse(request("/workspace/mcp/server-card"));
  ok(card);
  const canonical = discoveryCatalogResponse(
    request("/.well-known/mcp/server-card.json")
  );
  ok(canonical);
  expect(await card.text()).toBe(await canonical.text());
  expect(
    discoveryCatalogResponse(request("/workspace/mcp", "POST"))
  ).toBeUndefined();
});

test.each([
  "https://avazal.example.com",
  "https://api.example.com",
])("uses an explicitly configured Workspace API origin: %s", async (api) => {
  const site = "https://avazal.example.com";
  const discover = (path: string) => {
    const response = discoveryCatalogResponse(
      new Request(`${site}${path}`),
      api
    );
    ok(response);
    return response;
  };

  const catalog = await discover("/.well-known/ard.json").json();
  expect(catalog.entries[0].url).toBe(
    `${site}/.well-known/mcp/server-card.json`
  );
  expect(catalog.entries[2].url).toBe(`${api}/workspace/v1/openapi.json`);
  for (const path of [
    "/.well-known/mcp/server-card.json",
    "/workspace/mcp/server-card",
  ]) {
    const card = await discover(path).json();
    expect(card.remotes).toEqual([
      { type: "streamable-http", url: `${api}/workspace/mcp` },
    ]);
  }
  const { linkset } = await discover("/.well-known/api-catalog").json();
  expect(linkset[1]["service-doc"][0].href).toBe(`${api}/workspace/v1/docs`);
});

test("does not claim unrelated requests or accept writes", () => {
  const post = discoveryCatalogResponse(
    request("/.well-known/api-catalog", "POST")
  );

  expect(discoveryCatalogResponse(request("/"))).toBeUndefined();
  expect(post?.status).toBe(405);
  expect(post?.headers.get("allow")).toBe("GET, HEAD");
});

test("robots discovers a schema feed of public product and developer resources", async () => {
  const robots = await Bun.file(
    new URL("../../public/robots.txt", import.meta.url)
  ).text();
  const schemaMapUrl = robots.match(SCHEMA_MAP)?.[1];
  ok(schemaMapUrl);
  const map = discoveryCatalogResponse(new Request(schemaMapUrl));
  ok(map);
  expect(map.headers.get("content-type")).toStartWith("application/xml");
  const xml = await map.text();
  expect(xml).toContain(
    "<sf:contentType>structuredData/schema.org</sf:contentType>"
  );
  const feedUrl = xml.match(FEED_URL)?.[1];
  ok(feedUrl);
  const feed = discoveryCatalogResponse(new Request(feedUrl));
  ok(feed);
  expect(feed.headers.get("content-type")).toStartWith("application/jsonl");
  const items = (await feed.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        url: "https://www.avazal.com/",
      }),
      expect.objectContaining({
        "@context": "https://schema.org",
        "@type": "TechArticle",
        url: "https://api.avazal.com/workspace/v1/docs",
      }),
    ])
  );
  const head = discoveryCatalogResponse(
    new Request(feedUrl, { method: "HEAD" })
  );
  expect(head?.headers.get("content-type")).toBe(
    feed.headers.get("content-type")
  );
  expect(await head?.text()).toBe("");
});
