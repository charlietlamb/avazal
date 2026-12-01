import { describe, expect, test } from "bun:test";
import { quotedBody, splitMessageText } from "@/mail/email/text/message-text";

describe("quotedBody", () => {
  test("drops the attribution line and the quote markers", () => {
    expect(
      quotedBody(
        "On Tue, Oct 8, 2026 at 9:12 AM Lena Ortiz wrote:\n> Hi all,\n>\n> Ship it."
      )
    ).toBe("Hi all,\n\nShip it.");
  });

  test("drops an attribution wrapped over two lines", () => {
    expect(
      quotedBody(
        "On Tue, Oct 8, 2026 at 9:12 AM Lena Ortiz\n<lena@x.co> wrote:\n> Hi"
      )
    ).toBe("Hi");
  });

  test("leaves other quoted blocks as they are", () => {
    expect(quotedBody("From: Lena\nSent: Tuesday\n  indented")).toBe(
      "From: Lena\nSent: Tuesday\n  indented"
    );
  });
});

describe("splitMessageText", () => {
  test.each([
    [
      "keeps single newlines inside a paragraph",
      "Thanks,\nMarcus",
      { body: "Thanks,\nMarcus", signature: null, quoted: null },
    ],
    [
      "keeps blank-line paragraphs and runs of blank lines",
      "One\n\nTwo\n\n\nThree",
      { body: "One\n\nTwo\n\n\nThree", signature: null, quoted: null },
    ],
    [
      "treats CRLF like LF",
      "One\r\nTwo\r\n\r\nThree",
      { body: "One\nTwo\n\nThree", signature: null, quoted: null },
    ],
    [
      "keeps leading indentation and lists",
      "Agenda:\n    09:00  Metrics\n- one\n- two",
      {
        body: "Agenda:\n    09:00  Metrics\n- one\n- two",
        signature: null,
        quoted: null,
      },
    ],
    [
      "drops blank lines at the edges only",
      "\n\n  Indented first line\n\n",
      { body: "  Indented first line", signature: null, quoted: null },
    ],
    [
      "splits the signature at the -- delimiter",
      "See you then.\n\n-- \nPriya Raman\nFoundry Club",
      {
        body: "See you then.",
        signature: "Priya Raman\nFoundry Club",
        quoted: null,
      },
    ],
    [
      "folds an attributed reply",
      "Sounds good.\n\nOn Mon, Oct 13, 2026 at 10:02 AM Charlie <c@x.test> wrote:\n> Earlier\n>\n> Charlie",
      {
        body: "Sounds good.",
        signature: null,
        quoted:
          "On Mon, Oct 13, 2026 at 10:02 AM Charlie <c@x.test> wrote:\n> Earlier\n>\n> Charlie",
      },
    ],
    [
      "folds an attribution wrapped over two lines",
      "Yes.\n\nOn Mon, Oct 13, 2026 at 10:02 AM Charlie Lamb <charlie@avazal.test>\nwrote:\n> Earlier",
      {
        body: "Yes.",
        signature: null,
        quoted:
          "On Mon, Oct 13, 2026 at 10:02 AM Charlie Lamb <charlie@avazal.test>\nwrote:\n> Earlier",
      },
    ],
    [
      "folds bare > quotes",
      "Agreed.\n> earlier text",
      { body: "Agreed.", signature: null, quoted: "> earlier text" },
    ],
    [
      "keeps an interleaved quote inline and still finds the signature",
      "Notes below.\n\n> Can you send notes?\n\nSure, here they are.\n\n-- \nSarah",
      {
        body: "Notes below.\n\n> Can you send notes?\n\nSure, here they are.",
        signature: "Sarah",
        quoted: null,
      },
    ],
    [
      "folds an Outlook header block",
      "Kind regards,\nSarah\n\nFrom: Charlie Lamb <c@x.test>\nSent: Thursday\nSubject: Q",
      {
        body: "Kind regards,\nSarah",
        signature: null,
        quoted: "From: Charlie Lamb <c@x.test>\nSent: Thursday\nSubject: Q",
      },
    ],
    [
      "does not fold a forwarded message",
      "See below.\n\n---------- Forwarded message ---------\nFrom: Ana <a@x.test>\nDate: Fri\n\nHi",
      {
        body: "See below.\n\n---------- Forwarded message ---------\nFrom: Ana <a@x.test>\nDate: Fri\n\nHi",
        signature: null,
        quoted: null,
      },
    ],
    [
      "does not fold a body that opens with a quote",
      "> just a quote",
      { body: "> just a quote", signature: null, quoted: null },
    ],
    [
      "signature before the quoted reply",
      "Yes\n-- \nSam\n\nOn Tue, Oct 14, 2026 Ana wrote:\n> Q",
      {
        body: "Yes",
        signature: "Sam",
        quoted: "On Tue, Oct 14, 2026 Ana wrote:\n> Q",
      },
    ],
  ])("%s", (_, text, expected) => {
    expect(splitMessageText(text)).toEqual(expected);
  });
});
