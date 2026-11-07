import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ImportPlanConversation } from "@avazal/schema/chat/messages/import";
import { Option } from "effect";
import { newestTs } from "../message-ts";
import { hasNewer, importOrder } from "./import-order";

const conversation = (
  id: string,
  latest: string | null,
  direct = false
): ImportPlanConversation => ({
  conversationId: ExternalId.make(id),
  direct,
  backfill: "partial",
  before: null,
  latest: latest === null ? null : ExternalId.make(latest),
});

const counts = (
  entries: readonly (readonly [string, string | null, boolean])[]
) =>
  Option.some(
    new Map(entries.map(([id, latest, unread]) => [id, { latest, unread }]))
  );

describe("import order", () => {
  test("unread first, then direct, then the newest activity", () => {
    const ordered = importOrder(
      [
        conversation("C_OLD", "1700000000.000100"),
        conversation("C_NEW", "1700000000.000101"),
        conversation("C_NONE", null),
        conversation("D_DM", "1600000000.000000", true),
        conversation("C_UNREAD", "1500000000.000000"),
        conversation("C_COUNTED", "1700000000.000050"),
      ],
      counts([
        ["C_UNREAD", "1500000000.000000", true],
        ["C_COUNTED", "1800000000.000000", false],
      ])
    );
    expect(ordered.map(({ conversationId }) => conversationId)).toEqual([
      ExternalId.make("C_UNREAD"),
      ExternalId.make("D_DM"),
      ExternalId.make("C_COUNTED"),
      ExternalId.make("C_NEW"),
      ExternalId.make("C_OLD"),
      ExternalId.make("C_NONE"),
    ]);
  });

  test("a count newer by one microsecond is newer", () => {
    const known = conversation("C1", "1700000000.000100");
    expect([
      hasNewer(counts([["C1", "1700000000.000101", false]]), known),
      hasNewer(counts([["C1", "1700000000.000100", false]]), known),
      hasNewer(counts([["C1", null, false]]), known),
      hasNewer(Option.none(), known),
      hasNewer(
        counts([["C1", "1800000000.000000", false]]),
        conversation("C1", null)
      ),
    ]).toEqual([true, false, false, false, false]);
  });

  test("newest ts keeps the fallback unless a message is newer", () => {
    expect([
      newestTs(
        [{ ts: "1700000000.000100" }, { ts: "1700000000.000099" }],
        null
      ),
      newestTs([{ ts: "1700000000.000100" }], "1700000000.000200"),
      newestTs([{ nope: true }], "1700000000.000200"),
      newestTs([], null),
    ]).toEqual([
      "1700000000.000100",
      "1700000000.000200",
      "1700000000.000200",
      null,
    ]);
  });
});
