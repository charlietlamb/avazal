import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { DocumentSource } from "../../src/documents/documents";

const source = (workspaceId?: string) => ({
  provider: "slack",
  remoteId: "F123",
  url: null,
  canWrite: true,
  ...(workspaceId === undefined ? {} : { workspaceId }),
});

const roundTrip = (input: unknown) =>
  Schema.encodeSync(DocumentSource)(
    Schema.decodeUnknownSync(DocumentSource)(input)
  );

describe("DocumentSource.workspaceId", () => {
  test("keeps a chat workspace id unchanged on the wire", () => {
    expect(roundTrip(source("chws_abc"))).toEqual(source("chws_abc"));
  });

  test("drops a malformed id instead of failing the whole source", () => {
    expect(roundTrip(source("T0123"))).toEqual(source());
  });

  test("stays optional", () => {
    expect(roundTrip(source())).toEqual(source());
  });
});
