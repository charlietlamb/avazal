import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { useEffect, useRef } from "react";
import { entersReauth } from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import { syncStatus } from "@/mail/data/mailbox-status";

export function useReconnectToast(
  mailboxes: readonly InboxMailbox[] | undefined
) {
  const needsReconnect =
    mailboxes === undefined
      ? undefined
      : (syncStatus(mailboxes)?.needsReconnect ?? false);
  const previous = useRef(false);
  useEffect(() => {
    if (needsReconnect === undefined) {
      return;
    }
    if (entersReauth(previous.current, needsReconnect)) {
      toastAppError({
        _tag: "ReconnectRequired",
        message: null,
        traceId: null,
      });
    }
    previous.current = needsReconnect;
  }, [needsReconnect]);
}
