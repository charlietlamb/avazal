import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  NEW_SOURCE,
  NO_WHEN,
  withPromptReads,
  withSource,
} from "@/triggers/when-values";

const SHIPPED_ID = ConversationId.make("chcv_shipped");
const LAUNCHES_ID = ConversationId.make("chcv_launches");
const SHIPPED = { kind: "channel", id: SHIPPED_ID, label: "shipped" } as const;
const LAUNCHES = {
  kind: "channel",
  id: LAUNCHES_ID,
  label: "launches",
} as const;
const BOB = { kind: "person", id: "bob@example.com", label: "Bob" } as const;

describe("withPromptReads", () => {
  test("a schedule reads the channels picked in the prompt, once each", () => {
    const when = withSource(NO_WHEN, {
      ...NEW_SOURCE.Schedule,
      reads: [SHIPPED_ID],
    });
    expect(withPromptReads(when, [SHIPPED, BOB, LAUNCHES]).sources).toEqual([
      { ...NEW_SOURCE.Schedule, reads: [SHIPPED_ID, LAUNCHES_ID] },
    ]);
  });

  test("message triggers never take their channels from the prompt", () => {
    const when = withSource(NO_WHEN, NEW_SOURCE.Message);
    expect(withPromptReads(when, [SHIPPED])).toEqual(when);
  });
});
