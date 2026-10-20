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
      '<p style="margin-top: 0px !important; margin-bottom: 0px !important;"><a>a</a><a>b</a><img alt="c"><a href="https://x.example/" target="_blank" rel="noopener noreferrer">d</a><img src="/v1/mail/image?u=x&amp;s=y" alt="e"></p>'
    );
  });

  test("form controls go with their text", () => {
    expect(
      bodyOf(
        "<p>Pick one</p><select><option>corp.example</option></select><button>Sign in</button>"
      ).textContent
    ).toBe("Pick one");
  });
});
