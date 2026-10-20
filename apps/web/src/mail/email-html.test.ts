import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { emailDocument } from "@/mail/email-html";
import { useDom } from "@/mail/fixtures/dom";

const THEME = {
  fontUrl: "f.woff2",
  ink: "#111",
  link: "#000",
  muted: "#999",
  quiet: "#666",
};

const bodyOf = (html: string) =>
  new JSDOM(
    emailDocument(html, { showImages: true, showQuoted: false }, THEME, false)
      .srcDoc
  ).window.document.body;

useDom();

describe("emailDocument", () => {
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

  test("shown images load through the image proxy", () => {
    const html =
      '<style>.hero{background:url(https://cdn.example/bg.png)}</style><table background="https://cdn.example/t.png"><tr><td><img src="//cdn.example/a.png" srcset="https://cdn.example/a@2x.png 2x" alt="a"></td></tr></table>';
    const { document } = new JSDOM(
      emailDocument(html, { showImages: true, showQuoted: false }, THEME, false)
        .srcDoc
    ).window;
    const image = document.querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      "/v1/mail/image?url=https%3A%2F%2Fcdn.example%2Fa.png"
    );
    expect(image?.hasAttribute("srcset")).toBe(false);
    expect(document.querySelector("table")?.getAttribute("background")).toBe(
      "/v1/mail/image?url=https%3A%2F%2Fcdn.example%2Ft.png"
    );
    expect(document.body.parentElement?.innerHTML).toContain(
      'url("/v1/mail/image?url=https%3A%2F%2Fcdn.example%2Fbg.png")'
    );
  });

  test("proxy urls written into the email itself are dropped", () => {
    const { document } = new JSDOM(
      emailDocument(
        '<div style="background:url(/v1/mail/image?url=x)"><img src="/v1/mail/image?url=x" alt="a"></div>',
        { showImages: false, showQuoted: false },
        THEME,
        false
      ).srcDoc
    ).window;
    expect(document.querySelector("img")?.hasAttribute("src")).toBe(false);
    expect(document.body.innerHTML).not.toContain("/v1/mail/image");
  });

  test("form controls go with their text", () => {
    expect(
      bodyOf(
        "<p>Pick one</p><select><option>corp.example</option></select><button>Sign in</button>"
      ).textContent
    ).toBe("Pick one");
  });
});
