import { describe, expect, test } from "bun:test";
import { admits, clientOf } from "./local-mcp-guard";

const PORT = 29_981;

describe("admits", () => {
  test("accepts loopback requests from local programs", () => {
    expect(admits({ host: "127.0.0.1:29981", origin: undefined }, PORT)).toBe(
      true
    );
    expect(admits({ host: "localhost:29981", origin: undefined }, PORT)).toBe(
      true
    );
  });

  test("refuses any request a web page could send", () => {
    expect(
      admits({ host: "127.0.0.1:29981", origin: "https://evil.test" }, PORT)
    ).toBe(false);
    expect(admits({ host: "127.0.0.1:29981", origin: "null" }, PORT)).toBe(
      false
    );
  });

  test("refuses rebinding hosts and other ports", () => {
    expect(admits({ host: "evil.test:29981", origin: undefined }, PORT)).toBe(
      false
    );
    expect(admits({ host: "127.0.0.1:80", origin: undefined }, PORT)).toBe(
      false
    );
    expect(admits({ host: undefined, origin: undefined }, PORT)).toBe(false);
  });
});

describe("clientOf", () => {
  test("reads the product token from the user agent", () => {
    expect(clientOf("claude-code/2.0.1 (external, cli)")).toBe("claude-code");
    expect(clientOf("Codex/0.9")).toBe("codex");
  });

  test("falls back when the client does not say", () => {
    expect(clientOf(undefined)).toBe("mcp");
    expect(clientOf("")).toBe("mcp");
  });
});
