import type { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toAppError } from "@/errors/app-error";
import { type ErrorMeta, handledInline } from "@/errors/error-policy";
import { STILL_UPLOADING } from "@/mail/compose/compose-attachments";
import {
  type SendCheckSource,
  useSendGate,
} from "@/mail/sending/use-send-gate";

interface SendOptions {
  readonly acknowledged: readonly Acknowledgement[];
  readonly sendAt?: Date;
}

export interface GatedDelivery {
  readonly deliver: (options: SendOptions) => Promise<void>;
  readonly source: SendCheckSource;
}

interface GatedInput<Payload> {
  readonly payload: Payload;
  readonly sendAt: Date | undefined;
}

export function useGatedSend<Payload>({
  failureNotice,
  initial,
  meta,
  onSent,
  prepare,
}: {
  readonly failureNotice: (error: unknown) => string;
  readonly initial: () => SendCheckSource | null;
  readonly meta: ErrorMeta;
  readonly onSent?: () => void;
  readonly prepare: (payload: Payload) => Promise<GatedDelivery>;
}) {
  const gate = useSendGate(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const send = useMutation({
    meta,
    mutationFn: async ({ payload, sendAt }: GatedInput<Payload>) => {
      const { source, deliver } = await prepare(payload);
      const outcome = await gate.review(source);
      if (outcome.kind === "send") {
        await deliver({
          acknowledged: outcome.acknowledged,
          ...(sendAt === undefined ? {} : { sendAt }),
        });
      }
      return outcome;
    },
    onMutate: () => setNotice(null),
    onSuccess: (outcome) => {
      if (outcome.kind === "held") {
        setNotice(outcome.notice);
        return;
      }
      onSent?.();
    },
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

  return {
    dialog: gate.dialog,
    issues: gate.issues,
    notice,
    send,
    sent: send.data?.kind === "send",
    ready,
    setNotice,
    watch: gate.watch,
  };
}
