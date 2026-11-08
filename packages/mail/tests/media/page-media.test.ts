import { describe, expect, test } from "bun:test";
import { pageIcons, pageImage } from "../../src/domain/pages/page-media";

const DOCS = new URL("https://docs.example.com/changelog");

const MINTLIFY_HEAD = `
<link rel="icon" type="image/png" sizes="32x32" href="/favicon/light-32.png" media="(prefers-color-scheme: light)">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon/dark-32.png" media="(prefers-color-scheme: dark)">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple.png">`;

describe("pageIcons", () => {
  test("prefers the icon for the viewer's colour scheme", () => {
    expect(pageIcons(MINTLIFY_HEAD, DOCS, "dark")[0]).toBe(
      "https://docs.example.com/favicon/dark-32.png"
    );
    expect(pageIcons(MINTLIFY_HEAD, DOCS, "light")[0]).toBe(
      "https://docs.example.com/favicon/light-32.png"
    );
  });

  test("skips svg icons and ends with favicon.ico then Google", () => {
    const icons = pageIcons(MINTLIFY_HEAD, DOCS, "light");
    expect(icons.some((icon) => icon.endsWith(".svg"))).toBe(false);
    expect(icons.slice(-2)).toEqual([
      "https://docs.example.com/favicon.ico",
      "https://www.google.com/s2/favicons?sz=64&domain=docs.example.com",
    ]);
  });

  test("falls back to favicon.ico when a page declares no icon", () => {
    expect(pageIcons("<title>App</title>", DOCS, "dark")[0]).toBe(
      "https://docs.example.com/favicon.ico"
    );
  });
});

const cleanshotPage = (media: object) =>
  `<meta property="og:image" content="https://brief.example.com/thumb.jpg?a=1&amp;b=2">
<script>window.cleanshotCloudMedia=JSON.parse('${JSON.stringify(media).replaceAll('"', "\\u0022").replaceAll("/", "\\/")}');</script>`;

describe("pageImage", () => {
  const share = new URL("https://cleanshot.com/share/abc");

  test("reads the full image from a CleanShot share page", () => {
    expect(
      pageImage(
        cleanshotPage({
          is_image: true,
          media_url: "https://media.example.com/shot.png?sig=1",
        }),
        share
      )
    ).toBe("https://media.example.com/shot.png?sig=1");
  });

  test("uses the og:image thumbnail for CleanShot videos", () => {
    expect(
      pageImage(
        cleanshotPage({
          is_image: false,
          media_url: "https://media.example.com/clip.mp4",
        }),
        share
      )
    ).toBe("https://brief.example.com/thumb.jpg?a=1&b=2");
  });

  test("falls back to og:image when the CleanShot data is malformed", () => {
    expect(
      pageImage(
        `<script>window.cleanshotCloudMedia = JSON.parse('{not json')</script><meta property="og:image" content="/thumb.png">`,
        share
      )
    ).toBe("https://cleanshot.com/thumb.png");
  });

  test("resolves a relative og:image and returns nothing without one", () => {
    expect(
      pageImage(`<meta name="twitter:image" content="/card.png">`, DOCS)
    ).toBe("https://docs.example.com/card.png");
    expect(pageImage("<title>Plain</title>", DOCS)).toBeNull();
  });
});
