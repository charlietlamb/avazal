import type { ThreadRow } from "@avazal/schema/mail-ai";
import { useLayoutEffect } from "react";
import { rememberTab } from "@/mail/use-thread-tabs";

export function useRememberThread(row: ThreadRow | null) {
  const id = row?.id;
  const subject = row?.subject;
  const from = row?.from;
  const fromEmail = row?.fromEmail;
  useLayoutEffect(() => {
    if (
      id !== undefined &&
      subject !== undefined &&
      from !== undefined &&
      fromEmail !== undefined
    ) {
      rememberTab({ id, subject, from, fromEmail });
    }
  }, [id, subject, from, fromEmail]);
}
