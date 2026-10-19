import { useEffect, useEffectEvent } from "react";
import { useMailActions } from "@/mail/mail-actions";
import { openedSession, readDelay, readDwellMs } from "@/mail/read-marker";
import { useMailUiSelect } from "@/mail/use-mail-ui";

const READ_DWELL_MS = readDwellMs(import.meta.env.VITE_MAIL_READ_DWELL_MS);

export function useReadOnOpen(threadId: string | null, unread: boolean) {
  const reading = useMailUiSelect((state) => state.reading);
  const { act } = useMailActions();
  const delay = readDelay(
    openedSession(reading, threadId),
    unread,
    READ_DWELL_MS
  );
  const markRead = useEffectEvent((id: string) => act(id, "markRead"));

  useEffect(() => {
    if (threadId === null || delay === null) {
      return;
    }
    const timer = setTimeout(() => markRead(threadId), delay);
    return () => clearTimeout(timer);
  }, [threadId, delay]);
}
