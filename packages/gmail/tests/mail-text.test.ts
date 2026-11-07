import { describe, expect, test } from "bun:test";
import { decodeEntities } from "@avazal/schema/mail/content/html-entities";
import { htmlText, plainText, snippetText } from "../src/messages/mail-text";

describe("snippetText", () => {
  test.each([
    [
      "What&#39;s new with your data this week?",
      "What's new with your data this week?",
    ],
    ["You&#39;ll find &quot;insights&quot;", 'You\'ll find "insights"'],
    ["Q&amp;A: Pricing &lt;&gt; Packaging", "Q&A: Pricing <> Packaging"],
    ["Visa &bull;&bull;&bull;&bull; 4242", "Visa •••• 4242"],
    ["caf&#xE9; &#233;t&eacute;", "café été"],
    ["emoji &#128075; hi", "emoji 👋 hi"],
    ["a&nbsp;&nbsp;b  \n c", "a b c"],
    ["AT&T stays & so does &unknown;", "AT&T stays & so does &unknown;"],
    [
      "&#0; and &#x110000; are left alone",
      "&#0; and &#x110000; are left alone",
    ],
  ])("%p", (raw, expected) => {
    expect(snippetText(raw)).toBe(expected);
  });
});

describe("decodeEntities", () => {
  test("decodes &amp; once, so an escaped entity stays an entity", () => {
    expect(decodeEntities("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
  });
});

describe("plainText", () => {
  test.each([
    ["CRLF becomes LF", "a\r\nb\r\n\r\nc", "a\nb\n\nc"],
    ["bare CR becomes LF", "a\rb", "a\nb"],
    ["keeps single newlines", "one\ntwo\nthree", "one\ntwo\nthree"],
    ["keeps runs of blank lines", "a\n\n\n\nb", "a\n\n\n\nb"],
    [
      "keeps leading indentation",
      "list:\n    09:00 Metrics",
      "list:\n    09:00 Metrics",
    ],
    [
      "trims trailing spaces on lines",
      "Thanks,  \nMarcus\t",
      "Thanks,\nMarcus",
    ],
    ["drops blank lines at the edges", "\n\n  \nHi\n\n\n", "Hi"],
    ["keeps the signature separator's space", "Hi\n-- \nSam", "Hi\n-- \nSam"],
    [
      "keeps hard wraps without format=flowed",
      "a long line that\nwraps at 72",
      "a long line that\nwraps at 72",
    ],
  ])("%s", (_, input, expected) => {
    expect(plainText(input)).toBe(expected);
  });

  test.each([
    [
      "joins soft breaks and keeps the space",
      "The toggle should \r\ndefault to monthly. \r\nThanks.\r\n\r\nSarah",
      false,
      "The toggle should default to monthly. Thanks.\n\nSarah",
    ],
    [
      "delsp removes the soft-break space",
      "check \r\nlist is live, con \r\nnecting scanners.",
      true,
      "checklist is live, connecting scanners.",
    ],
    [
      "joins quoted lines at the same depth only",
      "> Can you send notes \r\n> by Friday?\r\n>> older \r\n>> reply\r\nMine",
      false,
      "> Can you send notes by Friday?\n>> older reply\nMine",
    ],
    [
      "removes space stuffing",
      " From the team: thanks.",
      false,
      "From the team: thanks.",
    ],
    [
      "never joins the signature separator",
      "Bye\r\n-- \r\nSarah",
      false,
      "Bye\n-- \nSarah",
    ],
    ["a soft line at the end stays", "trailing soft ", false, "trailing soft"],
  ])("flowed: %s", (_, input, delsp, expected) => {
    expect(plainText(input, { flowed: true, delsp })).toBe(expected);
  });
});

describe("htmlText", () => {
  test.each([
    ["br is a single line break", "a<br>b<br/>c", "a\nb\nc"],
    ["two brs make a blank line", "a<br><br>b", "a\n\nb"],
    ["divs are lines", "<div>a</div><div>b</div>", "a\nb"],
    [
      "Gmail's empty div is a blank line",
      "<div>a</div><div><br></div><div>b</div>",
      "a\n\nb",
    ],
    [
      "a div ending in br does not double up",
      "<div>a<br></div><div>b</div>",
      "a\nb",
    ],
    ["paragraphs are separated by a blank line", "<p>a</p><p>b</p>", "a\n\nb"],
    [
      "Outlook MsoNormal paragraphs are single lines",
      '<p class="MsoNormal">a<o:p></o:p></p><p class="MsoNormal">b</p>',
      "a\nb",
    ],
    [
      "Outlook nbsp paragraphs are blank lines",
      "<p class=MsoNormal>a</p><p class=MsoNormal><o:p>&nbsp;</o:p></p><p class=MsoNormal>b</p>",
      "a\n\nb",
    ],
    [
      "collapses source whitespace",
      "<p>Hello\n   there,\n  friend</p>",
      "Hello there, friend",
    ],
    [
      "skips head, style and script",
      "<head><title>T</title><style>p{}</style></head><script>x()</script><p>Body</p>",
      "Body",
    ],
    [
      "drops comments and Outlook conditionals",
      "<!--[if mso]><p>mso</p><![endif]--><p>Shown</p>",
      "Shown",
    ],
    [
      "decodes entities",
      "<p>Tom&#39;s &amp; Q&amp;A &lt;3</p>",
      "Tom's & Q&A <3",
    ],
    [
      "keeps pre whitespace",
      "<pre>$ bun run build\n  apps/web\n\nexit 1</pre>",
      "$ bun run build\n  apps/web\n\nexit 1",
    ],
    [
      "bullets unordered lists",
      "<ul><li>one</li><li>two</li></ul>",
      "• one\n• two",
    ],
    [
      "numbers ordered lists",
      "<p>Steps:</p><ol><li>a</li><li>b</li></ol><p>Done</p>",
      "Steps:\n\n1. a\n2. b\n\nDone",
    ],
    [
      "quotes blockquotes",
      "<div>Reply</div><blockquote><div>Earlier</div><div>text</div></blockquote>",
      "Reply\n> Earlier\n> text",
    ],
    [
      "separates table cells",
      "<table><tr><td>Amount</td><td>$96.00</td></tr><tr><td>Date</td><td>Oct 18</td></tr></table>",
      "Amount $96.00\nDate Oct 18",
    ],
    [
      "keeps inline formatting inline",
      "<div>Meet on <b>Thursday</b> at <a href='x'>ten</a>.</div>",
      "Meet on Thursday at ten.",
    ],
    [
      "self-closing skipped tags do not swallow content",
      "<title/><p>Body</p>",
      "Body",
    ],
    [
      "a Gmail HTML signature becomes plain lines",
      '<div dir="ltr"><b>Olive Owner</b><br>Founder,&nbsp;Acme &amp; Co<div><a href="https://acme.example">acme.example</a></div><div><br></div><style>p{}</style>&#9742; +44&#x20;20</div>',
      "Olive Owner\nFounder, Acme & Co\nacme.example\n\n☎ +44 20",
    ],
    ["an empty signature stays empty", "<div><br></div>", ""],
  ])("%s", (_, input, expected) => {
    expect(htmlText(input)).toBe(expected);
  });
});
