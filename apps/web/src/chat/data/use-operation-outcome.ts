import { useState } from "react";
import { sendFailureStatus } from "../composer/sending/send-failure";

export function useOperationOutcome(error: unknown) {
  const [verifiedRejected, setVerifiedRejected] = useState<unknown>(null);
  const failure = error ? sendFailureStatus(error, "Slack") : null;
  return {
    failure,
    unresolved:
      error !== verifiedRejected &&
      (failure?._tag === "Unconfirmed" || failure?._tag === "Unsynced"),
    onRejected: () => setVerifiedRejected(error),
  };
}
