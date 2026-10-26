import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { Duration } from "effect";

export const writeRejection = (
  label: string,
  error: ChatWriteError
): Rejected => {
  switch (error._tag) {
    case "Rejected":
      return error;
    case "AuthRevoked":
      return new Rejected({
        reason: `Reconnect ${label} to keep going`,
        reconnect: true,
      });
    case "RateLimited":
      return new Rejected({
        reason: `${label} is busy. Try again in ${Math.ceil(Duration.toSeconds(error.retryAfter))}s`,
      });
    case "Transient":
      return new Rejected({ reason: `${label} did not respond` });
    case "ProviderUnavailable":
      return new Rejected({ reason: `${label} is not available` });
    case "OutcomeUnknown":
      return new Rejected({
        reason: `${label} did not confirm this. Check before trying again`,
        outcome: "unknown",
      });
    default:
      return error;
  }
};
