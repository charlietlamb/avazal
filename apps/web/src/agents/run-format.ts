import type { MessageVia, RunState } from "@avazal/schema/agents/runs/events";
import type { Delivery } from "@avazal/schema/agents/runs/harness";

export const DELIVERY_LABEL: Readonly<
  Record<Delivery, { readonly name: string; readonly note: string }>
> = {
  steer: { name: "Steer", note: "Redirect it as it works" },
  queue: { name: "Queue", note: "Send once it finishes this step" },
  interrupt: { name: "Interrupt", note: "Stop what it's doing and redirect" },
};

export const viaLabel = (via: MessageVia, agent: string) => {
  if (via === "slack") {
    return "from Slack";
  }
  return via === "vendor" ? `from ${agent}` : null;
};

const ENDED: Partial<Record<RunState, string>> = {
  done: "This run has finished",
  failed: "This run failed",
  cancelled: "This run was cancelled",
};

export const composerPlaceholder = (
  agent: string,
  state: RunState,
  delivery: readonly Delivery[]
) => {
  const ended = ENDED[state];
  if (ended !== undefined) {
    return ended;
  }
  if (state === "needs_input") {
    return `Reply to ${agent}`;
  }
  return delivery.includes("steer")
    ? `Steer ${agent}, or queue a follow-up`
    : `Message ${agent}`;
};
