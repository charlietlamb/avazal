import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS,
  SlackSidebarSnapshot,
} from "./chat-sidebar-sections";

const decode = Schema.decodeUnknownEither(SlackSidebarSnapshot);

const snapshotWith = (perSection: readonly number[]) => ({
  memberId: "U0ME",
  lastUpdated: 1,
  sections: perSection.map((count, index) => ({
    externalId: `S${index}`,
    type: "standard",
    name: `Section ${index}`,
    emoji: null,
    conversationIds: Array.from(
      { length: count },
      (_, id) => `C${index}x${id}`
    ),
  })),
});

describe("SlackSidebarSnapshot", () => {
  const half = SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS / 2;

  test("accepts conversations up to the total cap across sections", () => {
    expect(Either.isRight(decode(snapshotWith([half, half])))).toBe(true);
  });

  test("rejects more conversations across sections than the total cap", () => {
    expect(Either.isLeft(decode(snapshotWith([half, half, 1])))).toBe(true);
  });
});
