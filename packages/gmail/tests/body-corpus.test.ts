import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { toBody } from "../src/messages/body";
import { Message } from "../src/transport/wire";
import { BODY_FIXTURES } from "./fixtures/bodies";

const message = (payload: unknown) =>
  Schema.decodeUnknownSync(Message)({
    id: "m",
    threadId: "t",
    internalDate: "0",
    payload,
  });

describe("body extraction corpus", () => {
  test.each(
    BODY_FIXTURES.map((fixture) => [fixture.name, fixture] as const)
  )("%s", (_, fixture) => {
    const { html, text } = toBody(message(fixture.payload));
    expect({ html, text }).toEqual(fixture.expected);
  });
});
