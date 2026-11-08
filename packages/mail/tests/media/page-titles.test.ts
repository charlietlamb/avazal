import { afterAll, describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { pageTitle } from "../../src/domain/pages/page-title";
import { isPublicAddress } from "../../src/domain/pages/remote-image";
import { makePageTitles } from "../../src/services/media/page-titles";

const server: ReturnType<typeof Bun.serve> = Bun.serve({
  port: 0,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/session") {
      return new Response(
        "<html><head><title>Fix billing sync | Devin</title></head></html>",
        { headers: { "content-type": "text/html; charset=utf-8" } }
      );
    }
    if (pathname === "/" || pathname === "/app/42") {
      return new Response("<title>Acme | Sign in</title>", {
        headers: { "content-type": "text/html" },
      });
    }
    if (pathname === "/large") {
      return new Response(
        `<title>Large launch page</title>${"<p>filler</p>".repeat(60_000)}`,
        { headers: { "content-type": "text/html" } }
      );
    }
    if (pathname === "/json") {
      return Response.json({ title: "not a page" });
    }
    if (pathname === "/inside") {
      return Response.redirect(
        `http://inside.test:${server.port}/session`,
        302
      );
    }
    return new Response("missing", { status: 404 });
  },
});

afterAll(() => server.stop(true));

const ADDRESSES: Record<string, readonly string[]> = {
  localhost: ["127.0.0.1"],
  "inside.test": ["10.0.0.5"],
};

const titleOf = (path: string, host = "localhost") =>
  Effect.runPromise(
    Effect.flatMap(
      makePageTitles({
        allow: (address) => address === "127.0.0.1" || isPublicAddress(address),
        resolve: (hostname, done) => done(null, ADDRESSES[hostname] ?? []),
      }),
      (titles) => titles.title(`http://${host}:${server.port}${path}`)
    )
  );

describe("pageTitle", () => {
  test("prefers og:title and decodes entities", () => {
    expect(
      pageTitle(
        `<title>Site</title><meta property="og:title" content="Q&amp;A &#8212; notes">`
      )
    ).toBe("Q&A — notes");
  });

  test("keeps apostrophes and quotes inside the og:title", () => {
    expect(
      pageTitle(`<meta property="og:title" content="Bob's Burgers — Home">`)
    ).toBe("Bob's Burgers — Home");
    expect(
      pageTitle(`<meta name='twitter:title' content='Say "hi" today'>`)
    ).toBe('Say "hi" today');
  });

  test("falls back to the title tag and collapses whitespace", () => {
    expect(pageTitle("<title>\n  Pricing   brief \n</title>")).toBe(
      "Pricing brief"
    );
  });

  test("returns nothing for pages without a title", () => {
    expect(pageTitle("<p>hello</p>")).toBeNull();
  });
});

describe("PageTitles", () => {
  test("reads the title of a public html page", async () => {
    expect(await titleOf("/session")).toBe("Fix billing sync | Devin");
  });

  test("drops a title that is just the site's home page title", async () => {
    expect(await titleOf("/app/42")).toBeNull();
  });

  test("reads the title from the head of a page past the size cap", async () => {
    expect(await titleOf("/large")).toBe("Large launch page");
  });

  test("ignores responses that are not html", async () => {
    expect(await titleOf("/json")).toBeNull();
  });

  test("never follows a redirect to a private address", async () => {
    expect(await titleOf("/inside")).toBeNull();
  });

  test("refuses hosts that resolve to private addresses", async () => {
    expect(await titleOf("/session", "inside.test")).toBeNull();
  });
});
