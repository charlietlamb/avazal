import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { ChatOperations } from "./operations";

const decode = Schema.decodeUnknownSync(ChatOperations);

describe("ChatOperations", () => {
  test("operations an older API omits decode as Unsupported", () => {
    const operations = decode({
      schedule: { _tag: "Available", transport: "oauth" },
    });
    expect(operations.schedule).toEqual({
      _tag: "Available",
      transport: "oauth",
    });
    expect(operations.makePrivate).toEqual({ _tag: "Unsupported" });
  });
});
