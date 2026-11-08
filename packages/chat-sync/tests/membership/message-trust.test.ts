import { describe, expect, test } from "bun:test";
import type { ImportedMessage } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Option } from "effect";
import {
  notAfter,
  oldestId,
  trustedImport,
} from "../../src/domain/message-trust";

const message = (
  sentMillis: number,
  fields: { readonly authorId?: string; readonly editedMillis?: number } = {}
): ImportedMessage => ({
  id: ExternalId.make(String(sentMillis)),
  authorId: fields.authorId,
  sentMillis,
  editedMillis: fields.editedMillis,
});

const LATEST = 1_700_000_000_500;

const byNumber = (left: string, right: string) => Number(left) - Number(right);

describe("message trust", () => {
  test("a message or edit after the latest allowed time is rejected", () => {
    expect([
      notAfter(message(1_700_000_000_400), LATEST),
      notAfter(message(LATEST), LATEST),
      notAfter(message(1_700_000_000_501), LATEST),
      notAfter(
        message(1_700_000_000_400, { editedMillis: 1_700_000_001_000 }),
        LATEST
      ),
      notAfter(
        message(1_700_000_000_400, { editedMillis: Number.NaN }),
        LATEST
      ),
    ]).toEqual([true, true, false, false, false]);
  });

  test("imports are trusted from the viewer or from before live sync", () => {
    const since = Option.some(new Date(LATEST));
    expect([
      trustedImport(
        message(1_700_000_001_000, { authorId: "U1" }),
        "U1",
        since
      ),
      trustedImport(message(1_700_000_000_499), "U1", since),
      trustedImport(message(LATEST), "U1", since),
      trustedImport(message(1_800_000_000_000), "U1", Option.none()),
    ]).toEqual([true, true, false, true]);
  });

  test("the oldest id follows the provider's order", () => {
    expect([
      oldestId(byNumber, [message(3), message(1), message(2)]),
      oldestId(byNumber, []),
    ]).toEqual([Option.some(ExternalId.make("1")), Option.none()]);
  });
});
