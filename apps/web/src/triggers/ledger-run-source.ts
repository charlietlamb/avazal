import { ChainRef, Run } from "@avazal/ledger/schema/trigger-runs";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Schema } from "effect";
import type { RunLink } from "@/triggers/triggers-backend";

const LedgerRun = Schema.Struct({
  ...Run.fields,
  chain: Schema.NullOr(ChainRef),
  eventLabel: Schema.optional(Schema.String),
  sourceUrl: Schema.optional(Schema.String),
});

export type LedgerRun = typeof LedgerRun.Type;

export const decodeRun = Schema.decodeUnknownSync(LedgerRun);

const CHAIN_PATH = "/chains/";

const eventUrl = (value: string | null | undefined) => {
  const url = value ? URL.parse(value) : null;
  return url?.protocol === "https:" && !url.username && !url.password
    ? url.href
    : null;
};

export const ledgerRunSource = ({
  chain,
  eventLabel,
  sourceUrl,
}: Pick<LedgerRun, "chain" | "eventLabel" | "sourceUrl">): Pick<
  RunView,
  "title" | "externalUrl"
> =>
  chain === null
    ? {
        title: eventLabel?.trim() || "Slack message",
        externalUrl: eventUrl(sourceUrl),
      }
    : {
        title: `${chain.key} · ${chain.title}`,
        externalUrl: `${CHAIN_PATH}${chain.id}`,
      };

export const ledgerRunLink = ({
  externalUrl,
}: Pick<RunView, "externalUrl">): RunLink | null => {
  if (externalUrl?.startsWith(CHAIN_PATH)) {
    return {
      label: "Open chain",
      to: {
        to: "/chains/$chainId",
        params: { chainId: externalUrl.slice(CHAIN_PATH.length) },
      },
    };
  }
  const href = eventUrl(externalUrl);
  return href === null ? null : { label: "Open source", href };
};
