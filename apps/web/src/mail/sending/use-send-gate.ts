import type {
  Acknowledgement,
  SendBlock,
  SendVerdict,
  SendWarning,
} from "@avazal/schema/mail/sending/deliverability";
import type { VerdictRequest } from "@avazal/schema/mail/sending/sending-health";
import {
  keepPreviousData,
  queryOptions,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { fetchVerdict } from "@/mail/api/verdict-api";
import { SEND_CHECK_KEY } from "@/mail/data/mail-queries";
import {
  acknowledgementsOf,
  confirmDescription,
  type SendIssue,
  verdictCheck,
} from "@/mail/sending/send-check";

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

export function useSendGate(initial: () => SendCheckSource | null) {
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
