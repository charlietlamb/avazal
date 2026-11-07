import { describe, expect, test } from "bun:test";
import { decodeBody } from "./slack-http";

describe("slack http body", () => {
  test("keeps a multibyte character split across chunks intact", () => {
    const bytes = Buffer.from('{"text":"café 👋"}', "utf8");
    const splitAt = bytes.indexOf(0xf0) + 2;
    expect(
      JSON.parse(
        decodeBody([bytes.subarray(0, splitAt), bytes.subarray(splitAt)])
      )
    ).toEqual({ text: "café 👋" });
  });
});
