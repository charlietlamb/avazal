import { AsideRow } from "@/ledger/components/aside-section/aside-row";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { ChainLink } from "@/ledger/features/chains/chain-links";

export function ChainLinkRow({ link }: { readonly link: ChainLink }) {
  return (
    <AsideRow
      detail={link.detail}
      href={link.url}
      label={link.label}
      leading={<SourceIcon kind={link.kind} size={14} />}
      mono={link.mono}
      state={link.state}
    />
  );
}
