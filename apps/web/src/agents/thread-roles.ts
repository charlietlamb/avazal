import type { TranscriptPart } from "@avazal/schema/agents/runs/transcript";

export type UserRole = "prompt" | "message" | "queued";

export const userRole = (
  parts: readonly TranscriptPart[],
  index: number
): UserRole => {
  if (parts.findIndex((part) => part._tag === "User") === index) {
    return "prompt";
  }
  const part = parts[index];
  const afterText = index > parts.findLastIndex((p) => p._tag === "Text");
  return part?._tag === "User" && part.delivery === "queue" && afterText
    ? "queued"
    : "message";
};
