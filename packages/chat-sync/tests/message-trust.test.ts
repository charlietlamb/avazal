import { describe, expect, test } from "bun:test";
import { SlackMessage } from "@avazal/slack/message";
import { Option, Schema } from "effect";
import { notAfter, oldestTs, trustedImport } from "../src/domain/message-trust";

const message = (
  ts: string,
  fields: { readonly user?: string; readonly edited?: string } = {}
) =>
  Schema.decodeUnknownSync(SlackMessage)({
    ts,
    ...(fields.user === undefined ? {} : { user: fields.user }),
    ...(fields.edited === undefined ? {} : { edited: { ts: fields.edited } }),
  });

const LATEST = 1_700_000_000_500;

describe("message trust", () => {
  test("a message or edit after the latest allowed time is rejected", () => {
    expect([
      notAfter(message("1700000000.400000"), LATEST),
      notAfter(message("1700000000.500000"), LATEST),
      notAfter(message("1700000000.501000"), LATEST),
      notAfter(
        message("1700000000.400000", { edited: "1700000001.000000" }),
        LATEST
      ),
      notAfter(message("1700000000"), LATEST),
      notAfter(message("soon"), LATEST),
    ]).toEqual([true, true, false, false, true, false]);
  });

  test("imports are trusted from the viewer or from before live sync", () => {
    const since = Option.some(new Date(LATEST));
    expect([
      trustedImport(message("1700000001.000000", { user: "U1" }), "U1", since),
      trustedImport(message("1700000000.499000"), "U1", since),
      trustedImport(message("1700000000.500000"), "U1", since),
      trustedImport(message("1800000000.000000"), "U1", Option.none()),
    ]).toEqual([true, true, false, true]);
  });

  test("the oldest ts separates neighbouring microseconds", () => {
    expect([
      oldestTs([
        message("1700000000.000102"),
        message("1700000000.000101"),
        message("1700000000.000103"),
      ]),
      oldestTs([message("1699999999.999999"), message("1700000000")]),
      oldestTs([]),
    ]).toEqual([
      Option.some("1700000000.000101"),
      Option.some("1699999999.999999"),
      Option.none(),
    ]);
  });
});
