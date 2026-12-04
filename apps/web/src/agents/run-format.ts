import type { Delivery } from "@avazal/harnesses/schema/harness";
import type { MessageVia } from "@avazal/harnesses/schema/harness-event";
import type { RunState } from "@avazal/harnesses/schema/run-state";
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
    model === null ? null : modelLabel(model),
    costUsd === null ? null : costLabel(costUsd),
  ]
    .filter((part) => part !== null)
    .join(" · ");

export const isFilePath = (text: string) => FILE_PATH.test(text);

export const composerPlaceholder = (
  agent: string,
  state: RunState,
  delivery: readonly Delivery[]
) => {
  if (state === "needs_input") {
    return `Reply to ${agent}`;
  }
  return delivery.includes("steer")
    ? `Steer ${agent}, or queue a follow-up`
    : `Message ${agent}`;
};
