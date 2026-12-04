import { expect, test } from "bun:test";
import { makePublicOrigin } from "../src/http/public-origin";

const current = "https://api.work.avazal.com";
const previous = "https://api.avazal.com";
const originOf = makePublicOrigin(
  {
    api: current,
    aliases: [previous],
    site: "https://www.avazal.com",
    docs: "https://docs.avazal.com",
    allowLegacyTokens: false,
  },
  "http://localhost:3015"
);

test("the protected resource origin can only be selected from configuration", () => {
  expect(originOf(new Request(`${previous}/mcp`))).toBe(previous);
  expect(originOf(new Request("http://localhost:3015/mcp"))).toBe(
    "http://localhost:3015"
  );
  expect(
    originOf(
      new Request("http://runtime.internal/mcp", {
        headers: {
          "x-forwarded-host": "api.avazal.com",
          "x-forwarded-proto": "http",
        },
      })
    )
  ).toBe(previous);
  expect(
    originOf(
      new Request("http://runtime.internal/mcp", {
        headers: {
          "x-forwarded-host": "example.invalid",
          "x-forwarded-proto": "http",
        },
      })
    )
  ).toBe(current);
});
