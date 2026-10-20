import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { IMAGE_PROXY_PATH, makeImageLinks } from "../src/services/image-links";

const links = makeImageLinks("test-secret");

const partsOf = (link: string) => {
  const [signature = "", encoded = ""] = link
    .slice(IMAGE_PROXY_PATH.length + 1)
    .split("?u=");
  return { signature, encoded };
};

const targetOf = (link: string) => {
  const { signature, encoded } = partsOf(link);
  return links.target(signature, encoded);
};

const firstLink = (html: string) => {
  const match = new RegExp(`${IMAGE_PROXY_PATH}/[\\w-]+\\?u=[\\w-]+`).exec(
    html
  );
  return match?.[0] ?? "";
};

describe("ImageLinks", () => {
  test("signs img src and background attributes", () => {
    const html = links.rewrite(
      '<img src="https://cdn.example/a.png?w=1&amp;h=2"><td background=//cdn.example/bg.png>'
    );
    expect(html).not.toContain("cdn.example");
    const [first, second] =
      html.match(/\/v1\/mail\/image\/[\w-]+\?u=[\w-]+/g) ?? [];
    expect(Option.getOrNull(targetOf(first ?? ""))).toBe(
      "https://cdn.example/a.png?w=1&h=2"
    );
    expect(Option.getOrNull(targetOf(second ?? ""))).toBe(
      "https://cdn.example/bg.png"
    );
  });

  test("signs css urls in style attributes and blocks", () => {
    const html = links.rewrite(
      "<div style=\"background:url(&quot;https://cdn.example/a.png&quot;)\"></div><style>.x{background:url('https://cdn.example/b.png')}</style>"
    );
    expect(html).not.toContain("cdn.example");
    expect(Option.getOrNull(targetOf(firstLink(html)))).toBe(
      "https://cdn.example/a.png"
    );
  });

  test("gives the same image the same link", () => {
    const one = firstLink(
      links.rewrite('<img src="https://cdn.example/a.png">')
    );
    const two = firstLink(
      links.rewrite("<img src='https://cdn.example/a.png'>")
    );
    expect(one).toBe(two);
  });

  test("leaves known tracking pixels unsigned", () => {
    const html = '<img src="https://t.example/wf/open?upn=abc">';
    expect(links.rewrite(html)).toBe(html);
  });

  test("leaves links, cid and data images alone", () => {
    const html =
      '<a href="https://example.com">x</a><img src="cid:logo"><img src="data:image/png;base64,AA">';
    expect(links.rewrite(html)).toBe(html);
  });

  test("rejects tampered and foreign signatures", () => {
    const link = firstLink(
      links.rewrite('<img src="https://cdn.example/a.png">')
    );
    const { signature, encoded } = partsOf(link);
    const other = Buffer.from("http://169.254.169.254/").toString("base64url");
    expect(Option.isNone(links.target(signature, other))).toBe(true);
    expect(Option.isNone(links.target("short", encoded))).toBe(true);
    expect(
      Option.isNone(makeImageLinks("other-secret").target(signature, encoded))
    ).toBe(true);
  });
});
