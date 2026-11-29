import { expect, test } from "bun:test";
import { Schema } from "effect";
import { AccessJob, encodeAccessJob } from "../src/domain/jobs";

const decode = Schema.decodeUnknownSync(Schema.parseJson(AccessJob));

test("the daily schedule's payload and the local one both decode as PruneAccessEvents", () => {
  expect(
    decode('{"_tag":"PruneAccessEvents","at":"2026-11-29T00:00:00Z"}')
  ).toEqual({ _tag: "PruneAccessEvents" });
  expect(decode(encodeAccessJob({ _tag: "PruneAccessEvents" }))).toEqual({
    _tag: "PruneAccessEvents",
  });
});
