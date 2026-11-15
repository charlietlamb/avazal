import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toAppError } from "@/errors/app-error";
import { type ErrorMeta, handledInline } from "@/errors/error-policy";
import { STILL_UPLOADING } from "@/mail/compose/compose-attachments";

interface SendInput<Payload> {
  readonly payload: Payload;
  readonly sendAt: Date | undefined;
}

export function useSend<Payload>({
  deliver,
  failureNotice,
  meta,
  onSent,
}: {
  readonly deliver: (
    payload: Payload,
    sendAt: Date | undefined
  ) => Promise<void>;
  readonly failureNotice: (error: unknown) => string;
  readonly meta: ErrorMeta;
  readonly onSent?: () => void;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const send = useMutation({
    meta,
    mutationFn: ({ payload, sendAt }: SendInput<Payload>) =>
      deliver(payload, sendAt),
    onMutate: () => setNotice(null),
    onSuccess: () => onSent?.(),
    onError: (error) => {
      if (handledInline(meta, toAppError(error))) {
        setNotice(failureNotice(error));
      }
    },
  });

  const ready = (uploading: boolean) => {
    if (uploading && !send.isPending) {
      setNotice(STILL_UPLOADING);
    }
    return !(send.isPending || uploading);
  };

  return { notice, send, sent: send.isSuccess, ready, setNotice };
}
