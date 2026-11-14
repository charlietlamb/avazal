import type { MessageVia, RunState } from "@avazal/schema/agents/runs/events";
import type { Delivery } from "@avazal/schema/agents/runs/harness";
import type { RunUsage } from "@avazal/schema/agents/runs/transcript";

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

const ACRONYMS = new Set(["gpt", "glm"]);
const VERSION_DASH = /(\d)-(?=\d)/g;
const FILE_PATH = /^[\w.~@-]*(?:\/[\w.@-]+)+\.[A-Za-z]\w{0,5}$/;

export const modelLabel = (id: string) =>
  id
    .slice(id.lastIndexOf("/") + 1)
    .replace(VERSION_DASH, "$1.")
    .split("-")
    .map((word) =>
      ACRONYMS.has(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const costLabel = (usd: number) =>
  usd > 0 && usd < 0.01 ? "<$0.01" : USD.format(usd);

export const usageLabel = ({ costUsd, model }: RunUsage) =>
  [
    costUsd === null ? null : costLabel(costUsd),
    model === null ? null : modelLabel(model),
  ]
    .filter((part) => part !== null)
    .join(" · ");

export const isFilePath = (text: string) => FILE_PATH.test(text);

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
