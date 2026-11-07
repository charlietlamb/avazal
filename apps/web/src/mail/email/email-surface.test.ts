import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  type EmailSurface,
  isTrackingImage,
  surfaceOf,
} from "@/mail/email/email-surface";

const root = (html: string) => {
  const document = new Window().document;
  document.write(html);
  return document.documentElement as unknown as Element;
};

const image = (attributes: string) =>
  root(`<img ${attributes}>`).querySelector("img") as Element;

const SLASHY = `<div dir="ltr" style="font-family: Arial, sans-serif; font-size: 16px; line-height: 1.6;">
<p>Hey Charlie,</p>
<p>Made you a quick video on how Slashy would plug into Avazal:</p>
<p><b>• Drafts in your voice</b><br><b>• Follow-ups that send themselves</b></p>
<p>Watch it here: <a href="https://slashy.example/v/charlie">slashy.example/v/charlie</a></p>
<p><span style="background-color: transparent;">Worth 2 minutes, promise.</span></p>
<p><i>Harsha, founder at Slashy</i></p>
<table cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-top: 12px; color: #888888; font-size: 12px;">Sent with <a href="https://slashy.example">Slashy</a></td></tr></table>
<img src="https://t.slashy.example/o/8f2c.gif" width="1" height="1" alt="" style="display:block;border:0;">
</div>`;

describe("isTrackingImage", () => {
  test.each([
    ['width="1" height="1"', true],
    ['width="0" height="0"', true],
    ['style="width:2px;height:2px"', true],
    ['style="display:none" width="600"', true],
    ['style="visibility: hidden"', true],
    ['style="opacity:0"', true],
    ["hidden", true],
    ['width="4"', true],
    ['width="5" height="5"', false],
    ['width="600" height="200"', false],
    ['style="opacity:0.5"', false],
    ["", false],
  ])("%s", (attributes, expected) => {
    expect(isTrackingImage(image(attributes))).toBe(expected);
  });
});

describe("surfaceOf", () => {
  const cases: readonly (readonly [string, string, EmailSurface])[] = [
    ["Slashy personal mail with a footer table and pixel", SLASHY, "app"],
    ["Gmail-composed reply", '<div dir="ltr">Thanks!<br>Sam</div>', "app"],
    [
      "inline font styles alone",
      '<div style="font-family:Georgia;font-size:18px;color:#222">Hi</div>',
      "app",
    ],
    [
      "a 100% wrapper table without background",
      '<table width="100%"><tr><td>Hi there</td></tr></table>',
      "app",
    ],
    [
      "neutral backgrounds",
      '<p style="background:#ffffff">a</p><span style="background-color: rgba(0,0,0,0)">b</span><td bgcolor="#FFFFFF">c</td>',
      "app",
    ],
    [
      "a small signature logo",
      '<p>Ana</p><img src="https://x.example/logo.png" width="96" height="24">',
      "app",
    ],
    ["an unsized pasted image", '<p>See this</p><img src="cid:shot@x">', "app"],
    [
      "a fixed 600px layout table",
      '<table width="600"><tr><td>News</td></tr></table>',
      "paper",
    ],
    [
      "a max-width container",
      '<div style="max-width: 520px; margin: 0 auto">Alert</div>',
      "paper",
    ],
    [
      "a coloured background",
      '<div style="background-color:#f6f9fc">Receipt</div>',
      "paper",
    ],
    [
      "a bgcolor table",
      '<table bgcolor="#eeefe9"><tr><td>x</td></tr></table>',
      "paper",
    ],
    [
      "a background image attribute",
      '<table><tr><td background="https://x.example/bg.png">x</td></tr></table>',
      "paper",
    ],
    [
      "a hero image",
      '<p>Hi</p><img src="https://x.example/hero.png" width="560">',
      "paper",
    ],
    [
      "a style block with a coloured body",
      "<style>body{background:#101012}</style><p>x</p>",
      "paper",
    ],
    [
      "a hidden hero image does not count",
      '<p>Hi</p><img src="https://x.example/hero.png" width="560" style="display:none">',
      "app",
    ],
  ];

  test.each(cases)("%s", (_, html, expected) => {
    expect(surfaceOf(root(html), false)).toBe(expected);
  });

  test("designed mail that declares dark support goes native in dark mode", () => {
    const html =
      '<style>@media (prefers-color-scheme: dark){body{color:#eee}}</style><table width="600"><tr><td>x</td></tr></table>';
    expect([surfaceOf(root(html), false), surfaceOf(root(html), true)]).toEqual(
      ["paper", "native"]
    );
  });

  test("simple mail stays on the app surface in dark mode", () => {
    expect(surfaceOf(root(SLASHY), true)).toBe("app");
  });
});
