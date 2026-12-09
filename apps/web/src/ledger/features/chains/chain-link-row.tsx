import { AsideRow } from "@/ledger/components/aside-section/aside-row";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { ChainLink } from "@/ledger/features/chains/chain-links";
import { ChainUnlink } from "@/ledger/features/chains/chain-unlink";

export function ChainLinkRow({
  link,
  className,
}: {
  readonly link: ChainLink;
  readonly className?: string | undefined;
}) {
  return (
    <AsideRow
      action={
        link.confirmed ? (
          <ChainUnlink label={link.label} links={link.confirmed} />
        ) : undefined
      }
      className={className}
      detail={link.detail}
      href={link.url}
      label={link.label}
      leading={
        link.kind ? (
          <SourceIcon kind={link.kind} size={14} />
        ) : (
          <span className="size-3.5 shrink-0" />
        )
      }
      mono={link.mono}
      state={link.state}
    />
  );
}
