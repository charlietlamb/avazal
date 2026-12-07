import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { SourceKind } from "@/ledger/api/contract/source";
import { ACCOUNT_LABEL } from "@/ledger/features/people/account-label";

const PROVIDERS: readonly (readonly [string, SourceKind])[] = [
  ["github.com", "github"],
  ["linear.app", "linear"],
  ["slack.com", "slack"],
];

export interface ChainOrigin {
  readonly kind?: SourceKind;
  readonly label: string;
  readonly url: string;
}

const hostOf = (url: string) =>
  URL.canParse(url) ? new URL(url).hostname : "";

export const chainOrigin = ({
  url,
}: Pick<ChainSummary, "url">): ChainOrigin | undefined => {
  if (url === undefined) {
    return;
  }
  const host = hostOf(url);
  const kind = PROVIDERS.find(
    ([domain]) => host === domain || host.endsWith(`.${domain}`)
  )?.[1];
  return kind === undefined
    ? { url, label: "Open original" }
    : { url, kind, label: `Open in ${ACCOUNT_LABEL[kind]}` };
};
