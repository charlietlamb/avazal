import { describe, expect, test } from "bun:test";
import { GENERIC_SHARE_TITLE } from "@avazal/schema/api/open-graph";
import { assertProperty } from "@avazal/testing/property/runs";
import { hostileText } from "@avazal/testing/property/strings";
import { FastCheck } from "effect";
import { openGraphPage } from "../src/routes/open-graph";

const count = (text: string, char: string) => text.split(char).length - 1;

const shape = (page: string) => ({
  tags: count(page, "<"),
  quotes: count(page, '"'),
});

describe("openGraphPage", () => {
  test("a shared object gets the generic card, noindex, and its link", () => {
    const page = openGraphPage("lst_F0LIST");

    expect(page).toContain(
      `<meta property="og:title" content="${GENERIC_SHARE_TITLE}">`
    );
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).toContain(
      '<meta property="og:url" content="https://www.avazal.com/o/lst_F0LIST">'
    );
  });

  test("an id that isn't an object gets no link", () => {
    expect(openGraphPage("nope")).not.toContain("og:url");
  });

  test("no id can add a tag, break out of an attribute, or change the title", () => {
    const expected = shape(openGraphPage("lst_F0LIST"));
    assertProperty(
      FastCheck.property(
        FastCheck.constantFrom("lst_", "tsk_", "chcv_", "doc_"),
        hostileText(),
        (prefix, text) => {
          const page = openGraphPage(`${prefix}${text}`);
          expect(shape(page)).toEqual(expected);
          expect(count(page, GENERIC_SHARE_TITLE)).toBe(3);
        }
      )
    );
  });
});
