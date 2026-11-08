import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { emailDocument } from "@/mail/email/email-html";
import { useDom } from "@/mail/fixtures/dom";

const THEME = {
  fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
  ink: "#111",
  link: "#000",
  muted: "#999",
  quiet: "#666",
};

const bodyOf = (html: string) =>
  new JSDOM(
    emailDocument(html, { original: false, showQuoted: false }, THEME, false)
      .srcDoc
  ).window.document.body;

const LOCAL_IMAGES_ONLY = /img-src 'self'[^;]* data:(;|$)/;

useDom();

describe("emailDocument", () => {
  test("simple mail inherits application typography without a webfont", () => {
    const document = bodyOf("<p>Hello world</p>").ownerDocument;
    expect(document.head.textContent).toContain(
      `font-family:${THEME.fontFamily}`
    );
    expect(document.head.textContent).not.toContain("@font-face");
  });

  test("a body of only blank lines renders nothing", () => {
    expect(bodyOf("<div><br></div><p>&nbsp;</p><br>\n").innerHTML).toBe("");
  });

  test("blank lines around simple mail are trimmed", () => {
    expect(
      bodyOf("<div><br><br>Hi Sam,<br>See you.<br><br></div><div><br></div>")
        .innerHTML
    ).toBe(
      '<div style="margin-top: 0px !important; margin-bottom: 0px !important;">Hi Sam,<br>See you.</div>'
    );
  });

  test("relative URLs are dropped so nothing resolves against the app", () => {
    expect(
      bodyOf(
        '<p><a href="/settings">a</a><a href="#top">b</a><img src="/api/me" alt="c"><a href="https://x.example/">d</a><img src="/v1/mail/image?u=x&amp;s=y" alt="e"></p>'
      ).innerHTML
    ).toBe(
      '<p style="margin-top: 0px !important; margin-bottom: 0px !important;"><a>a</a><a>b</a><img alt="c"><a href="https://x.example/" target="_blank" rel="noopener noreferrer">d</a><img alt="e"></p>'
    );
  });

  test("signed proxy images load, direct remote images never do", () => {
    const signed =
      "/v1/mail/image/abc_DEF-123?u=aHR0cHM6Ly9jZG4uZXhhbXBsZS9hLnBuZw";
    const { document } = new JSDOM(
      emailDocument(
        `<style>.hero{background:url(${signed})}.x{background:url(https://cdn.example/x.png)}</style><table background="${signed}"><tr><td><img src="${signed}" srcset="https://cdn.example/a@2x.png 2x" alt="a"><img src="https://t.example/open.gif" alt="t"></td></tr></table>`,
        { original: false, showQuoted: false },
        THEME,
        false
      ).srcDoc
    ).window;
    const images = document.querySelectorAll("img");
    expect(images.length).toBe(1);
    expect(images[0]?.getAttribute("src")).toBe(signed);
    expect(images[0]?.hasAttribute("srcset")).toBe(false);
    expect(document.querySelector("table")?.getAttribute("background")).toBe(
      signed
    );
    const html = document.body.parentElement?.innerHTML ?? "";
    expect(html).toContain(`url(${signed})`);
    expect(html).not.toContain("cdn.example");
  });

  test("unsigned proxy urls written into the email itself are dropped", () => {
    const { document } = new JSDOM(
      emailDocument(
        '<div style="background:url(/v1/mail/image?url=x)"><img src="/v1/mail/image/x" alt="a"></div>',
        { original: false, showQuoted: false },
        THEME,
        false
      ).srcDoc
    ).window;
    expect(document.querySelector("img")?.hasAttribute("src")).toBe(false);
    expect(document.body.innerHTML).not.toContain("/v1/mail/image");
  });

  test("no tracker payload survives as a direct remote fetch", () => {
    const signed =
      "/v1/mail/image/abc_DEF-123?u=aHR0cHM6Ly9jZG4uZXhhbXBsZS9hLnBuZw";
    const payloads = [
      '<picture><source srcset="https://t.example/1.png"><img src="cid:logo" alt="p"></picture>',
      '<video poster="https://t.example/2.png"><source src="https://t.example/2.mp4"><track src="https://t.example/2.vtt"></video>',
      '<audio src="https://t.example/3.mp3"></audio>',
      "<div style=\"background-image:url('https://t.example/4.png')\">a</div>",
      "<style>@import url(https://t.example/5.css);@import 'https://t.example/5b.css';.x{background:image-set(\"https://t.example/5c.png\" 1x)}</style>",
      `<img src="${signed}" srcset="${signed} 1x, https://t.example/6.png 2x" alt="s">`,
      '<table background="https://t.example/7.png"><tr><td background="//t.example/7b.png">b</td></tr></table>',
      '<svg><image href="https://t.example/8.png"></image></svg>',
      '<link rel="stylesheet" href="https://t.example/9.css"><link rel="prefetch" href="https://t.example/9b">',
      '<meta http-equiv="refresh" content="0;url=https://t.example/10">',
      '<img src="\\\\t.example/11.png" alt="b"><img src="HTTPS://t.example/11b.png" alt="c">',
      '<object data="https://t.example/12"></object><embed src="https://t.example/12b"><input type="image" src="https://t.example/12c">',
      '<div data-src="https://t.example/13.png" lowsrc="https://t.example/13b.png">c</div>',
    ];
    const { srcDoc } = emailDocument(
      payloads.join(""),
      { original: false, showQuoted: true },
      THEME,
      false
    );
    const { document } = new JSDOM(srcDoc).window;
    expect(srcDoc).not.toContain("t.example");
    expect(
      [...document.querySelectorAll("video, audio, source, track, svg, link")]
        .length
    ).toBe(0);
    expect(document.querySelector("img[alt=s]")?.getAttribute("src")).toBe(
      signed
    );
    expect(document.querySelector("img[alt=p]")?.getAttribute("src")).toBe(
      "cid:logo"
    );
  });

  test("inline and data images stay", () => {
    const data = "data:image/png;base64,iVBORw0KGgo=";
    const { document } = new JSDOM(
      emailDocument(
        `<img src="cid:logo@x" alt="a"><img src="${data}" alt="b"><div style="background:url('${data}')">c</div>`,
        { original: false, showQuoted: false },
        THEME,
        false
      ).srcDoc
    ).window;
    expect(
      [...document.querySelectorAll("img")].map((image) =>
        image.getAttribute("src")
      )
    ).toEqual(["cid:logo@x", data]);
    expect(document.querySelector("div")?.getAttribute("style")).toContain(
      data
    );
  });

  test("the frame carries its own policy that blocks remote images", () => {
    const { document } = new JSDOM(
      emailDocument(
        "<p>Hi</p>",
        { original: false, showQuoted: false },
        THEME,
        false
      ).srcDoc
    ).window;
    const policy = document.head.firstElementChild;
    expect(policy?.getAttribute("http-equiv")).toBe("Content-Security-Policy");
    const content = policy?.getAttribute("content") ?? "";
    expect(content).toContain("default-src 'none'");
    expect(content).toMatch(LOCAL_IMAGES_ONLY);
    expect(content).not.toContain("https:");
  });

  test("form controls go with their text", () => {
    expect(
      bodyOf(
        "<p>Pick one</p><select><option>corp.example</option></select><button>Sign in</button>"
      ).textContent
    ).toBe("Pick one");
  });
});

describe("original view", () => {
  const designed =
    '<table width="600" bgcolor="#f4f4f4"><tr><td>Sale</td></tr></table>';

  test("marks a rethemed email as adapted and shows it as sent on request", () => {
    const fitted = emailDocument(
      "<p>Hi</p>",
      { original: false, showQuoted: false },
      THEME,
      true
    );
    const original = emailDocument(
      "<p>Hi</p>",
      { original: true, showQuoted: false },
      THEME,
      true
    );
    expect(fitted.adapted).toBe(true);
    expect(fitted.surface).toBe("app");
    expect(original.surface).toBe("paper");
    expect(original.version).not.toBe(fitted.version);
  });

  test("leaves a light-only designed email unadapted", () => {
    const email = emailDocument(
      designed,
      { original: false, showQuoted: false },
      THEME,
      true
    );
    expect(email.surface).toBe("paper");
    expect(email.adapted).toBe(false);
  });
});
