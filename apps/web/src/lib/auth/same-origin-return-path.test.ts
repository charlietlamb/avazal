import { expect, test } from "bun:test";
import { sameOriginReturnPath } from "./same-origin-return-path";

const ORIGIN = "https://www.avazal.com";

test("preserves the exact member path and query", () => {
  const path = "/chws_demo/v/canvas_FDEMO/?from=Slack&filter=a%20b&filter=c";
  expect(sameOriginReturnPath(path, ORIGIN)).toBe(path);
});

test("rejects external or ambiguous return paths", () => {
  for (const path of [
    "https://example.test/member",
    "//example.test/member",
    "//www.avazal.com/member",
    "/\\example.test/member",
    "/\texample.test/../..//example.test",
    "/.//example.test/member",
    "javascript:alert(1)",
    "member",
    "",
  ]) {
    expect(sameOriginReturnPath(path, ORIGIN)).toBe("/");
  }
});
