import type {
  Acknowledgement,
  SendBlock,
  SendVerdict,
  SendWarning,
} from "@avazal/schema/deliverability";
import type { VerdictRequest } from "@avazal/schema/sending-health";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toAppError } from "@/errors/app-error";
import {
  type ErrorMeta,
  handledInline,
  INLINE_ERRORS,
} from "@/errors/error-policy";
import { STILL_UPLOADING } from "@/mail/compose-attachments";
import { SEND_CHECK_KEY } from "@/mail/mail-queries";
import {
  acknowledgementsOf,
  confirmDescription,
  type SendIssue,
  verdictCheck,
} from "@/mail/send-check";
import { fetchVerdict } from "@/mail/verdict-api";

type GateOutcome =
  | { readonly kind: "send"; readonly acknowledged: readonly Acknowledgement[] }
  | { readonly kind: "held"; readonly notice: string | null };

export interface SendCheckSource {
  readonly key: string;
  readonly request: () => Promise<VerdictRequest | null>;
}

interface Confirming {
  readonly blocks: readonly SendBlock[];
  readonly resolve: (outcome: GateOutcome) => void;
  readonly warnings: readonly SendWarning[];
}

const CHECK_DELAY_MS = 500;
const CHECK_FRESH_MS = 30_000;
const CLEAR: SendVerdict = { blocks: [], warnings: [] };
const HELD: GateOutcome = { kind: "held", notice: null };
const NOTHING: SendCheckSource = {
  key: "",
  request: () => Promise.resolve(null),
};

const check = async (source: SendCheckSource) => {
  const request = await source.request();
  return request === null ? CLEAR : fetchVerdict(request);
};

const checkQuery = (source: SendCheckSource) =>
  queryOptions({
    queryKey: [...SEND_CHECK_KEY, source.key],
    queryFn: () => check(source),
    staleTime: CHECK_FRESH_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });

function useSendGate(initial: () => SendCheckSource | null) {
  const queryClient = useQueryClient();
  const [watched, setWatched] = useState(initial);
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const preflight = useQuery({
    ...checkQuery(watched ?? NOTHING),
    enabled: watched !== null,
    placeholderData: keepPreviousData,
  });
  const verdict = watched === null ? CLEAR : (preflight.data ?? CLEAR);

  const watch = (source: SendCheckSource | null) => {
    clearTimeout(timer.current);
    if (source === null) {
      setWatched(null);
      return;
    }
    timer.current = setTimeout(() => setWatched(source), CHECK_DELAY_MS);
  };

  const review = async (source: SendCheckSource): Promise<GateOutcome> => {
    clearTimeout(timer.current);
    const checked = await check(source);
    queryClient.setQueryData(checkQuery(source).queryKey, checked);
    setWatched(source);
    const result = verdictCheck(checked);
    switch (result.kind) {
      case "refused":
        return HELD;
      case "confirm":
        return new Promise<GateOutcome>((resolve) =>
          setConfirming({
            blocks: result.blocks,
            warnings: result.warnings,
            resolve,
          })
        );
      default:
        return {
          kind: "send",
          acknowledged: acknowledgementsOf([], checked.warnings),
        };
    }
  };

  const settle = (outcome: GateOutcome) => {
    confirming?.resolve(outcome);
    setConfirming(null);
  };

  const issues: readonly SendIssue[] = [...verdict.blocks, ...verdict.warnings];

  return {
    issues,
    review,
    watch,
    dialog: {
      open: confirming !== null,
      description: confirming
        ? confirmDescription(confirming.blocks, confirming.warnings)
        : "",
      onConfirm: () =>
        settle({
          kind: "send",
          acknowledged: confirming
            ? acknowledgementsOf(confirming.blocks, confirming.warnings)
            : [],
        }),
      onClose: () => settle(HELD),
    },
  };
}

interface SendOptions {
  readonly acknowledged: readonly Acknowledgement[];
  readonly sendAt?: Date;
}

interface GatedDelivery {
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
