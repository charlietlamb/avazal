import { describe, expect, test } from "bun:test";
import { replyStyle } from "../../src/domain/replies/reply-style";

const examples = (...texts: string[]) =>
  texts.map((text) => ({ text, toSender: true }));

describe("replyStyle", () => {
  test("takes the most common greeting line, sign-off and mean word count", () => {
    expect(
      replyStyle(
        examples(
          "佐藤様\n\nご連絡ありがとうございます。\n\nSam",
          "佐藤様\n\n承知しました。\n\nSam",
          "Hi Kenji,\n\nThanks, that is included.\n\nBest,\nSam"
        )
      )
    ).toEqual({ greeting: "佐藤様", signOff: "Sam", words: 8 });
  });

  test("treats an opening sentence as no greeting and a closing sentence as no sign-off", () => {
    expect(
      replyStyle(
        examples(
          "Tom! yes, would love that. let's sort a time\n\nSam",
          "ha, fair. see you then\n\nSam",
          "Thanks for the update.\nSee you then."
        )
      )
    ).toEqual({ greeting: null, signOff: "Sam", words: 23 / 3 });
  });

  test("has no style without examples", () => {
    expect(replyStyle([])).toEqual({
      greeting: null,
      signOff: null,
      words: null,
    });
  });
});
