import type { OwedItem } from "@avazal/schema/assistant/owed";
import { DateTime } from "effect";

const ASKED_AT = DateTime.unsafeMake("2026-01-01T09:00:00Z");

const PREVIEWS = [
  "Placeholder ask about as long as a real one?",
  "A shorter placeholder ask?",
  "Another placeholder ask with a little more text in it?",
] as const;

export const PLACEHOLDER_OWED: readonly OwedItem[] = PREVIEWS.map(
  (preview, index) => ({
    ref: {
      source: "chat",
      conversationId: "chcv_placeholder",
      id: `placeholder-${index}`,
    },
    conversationName: "placeholder",
    author: { name: "Placeholder name", external: false },
    preview,
    askedAt: ASKED_AT,
    group: "yours",
    reason: "direct",
    urgent: false,
    stage: "open",
  })
);
