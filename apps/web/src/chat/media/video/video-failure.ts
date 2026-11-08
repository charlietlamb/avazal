import type { ChatFile } from "@avazal/schema/chat/messages/message";

export type VideoFailure = "error" | "format" | "deleted" | "unavailable";

const GONE = new Set([403, 404, 410]);
const SOURCE_NOT_SUPPORTED = 4;

export const knownFailure = (file: ChatFile): VideoFailure | null => {
  if (file.deletedAt !== null) {
    return "deleted";
  }
  return file.access === "check" ? "unavailable" : null;
};

export const playbackFailure = (
  mediaErrorCode: number | null,
  probeStatus: number | null
): VideoFailure => {
  if (probeStatus !== null && GONE.has(probeStatus)) {
    return "unavailable";
  }
  const reachable = probeStatus !== null && probeStatus < 400;
  return reachable && mediaErrorCode === SOURCE_NOT_SUPPORTED
    ? "format"
    : "error";
};
