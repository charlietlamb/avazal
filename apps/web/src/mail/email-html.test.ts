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
  new JSDOM(emailDocument(html, { showQuoted: false }, THEME, false).srcDoc)
    .window.document.body;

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

  test("signed proxy images load, direct remote images never do", () => {
    const signed =
      "/v1/mail/image/abc_DEF-123?u=aHR0cHM6Ly9jZG4uZXhhbXBsZS9hLnBuZw";
    const { document } = new JSDOM(
      emailDocument(
        `<style>.hero{background:url(${signed})}.x{background:url(https://cdn.example/x.png)}</style><table background="${signed}"><tr><td><img src="${signed}" srcset="https://cdn.example/a@2x.png 2x" alt="a"><img src="https://t.example/open.gif" alt="t"></td></tr></table>`,
        { showQuoted: false },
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
        { showQuoted: false },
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
