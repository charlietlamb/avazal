import type {
  Acknowledgement,
  SendBlock,
  SendWarning,
} from "@avazal/schema/deliverability";
import type { VerdictRequest } from "@avazal/schema/sending-health";
import { useState } from "react";
import {
  acknowledgementsOf,
  confirmDescription,
  verdictCheck,
} from "@/mail/send-check";
import { fetchVerdict } from "@/mail/verdict-api";

export type GateOutcome =
  | { readonly kind: "send"; readonly acknowledged: readonly Acknowledgement[] }
  | { readonly kind: "held"; readonly notice: string | null };

type GateState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "warned";
      readonly key: string;
      readonly warnings: readonly SendWarning[];
    }
  | {
      readonly kind: "confirming";
      readonly blocks: readonly SendBlock[];
      readonly resolve: (outcome: GateOutcome) => void;
      readonly warnings: readonly SendWarning[];
    };

const IDLE: GateState = { kind: "idle" };
const HELD: GateOutcome = { kind: "held", notice: null };

export function useSendGate() {
  const [state, setState] = useState<GateState>(IDLE);

  const confirm = (
    blocks: readonly SendBlock[],
    warnings: readonly SendWarning[]
  ) =>
    new Promise<GateOutcome>((resolve) =>
      setState({ kind: "confirming", blocks, warnings, resolve })
    );

  const review = async (
    request: VerdictRequest,
    key: string
  ): Promise<GateOutcome> => {
    if (state.kind === "warned" && state.key === key) {
      setState(IDLE);
      return {
        kind: "send",
        acknowledged: acknowledgementsOf([], state.warnings),
      };
    }
    const check = verdictCheck(await fetchVerdict(request));
    switch (check.kind) {
      case "refused":
        setState(IDLE);
        return { kind: "held", notice: check.message };
      case "warn":
        setState({ kind: "warned", key, warnings: check.warnings });
        return HELD;
      case "confirm":
        return confirm(check.blocks, check.warnings);
      default:
        setState(IDLE);
        return { kind: "send", acknowledged: [] };
    }
  };

  const settle = (outcome: GateOutcome) => {
    if (state.kind === "confirming") {
      state.resolve(outcome);
    }
    setState(IDLE);
  };

  return {
    review,
    confirm,
    warnings: state.kind === "warned" ? state.warnings : [],
    dialog: {
      open: state.kind === "confirming",
      description:
        state.kind === "confirming"
          ? confirmDescription(state.blocks, state.warnings)
          : "",
      onConfirm: () =>
        settle({
          kind: "send",
          acknowledged:
            state.kind === "confirming"
              ? acknowledgementsOf(state.blocks, state.warnings)
              : [],
        }),
      onClose: () => settle(HELD),
    },
  };
}
