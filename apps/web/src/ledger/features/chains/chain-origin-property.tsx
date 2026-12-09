import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { ChainOrigin } from "@/ledger/features/chains/chain-origin";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyLink } from "@/ledger/features/chains/chain-property-link";

export function ChainOriginProperty({
  origin,
}: {
  readonly origin: ChainOrigin;
}) {
  return (
    <ChainProperty label="Source">
      <ChainPropertyLink href={origin.url}>
        {origin.kind ? <SourceIcon kind={origin.kind} size={14} /> : null}
        <span className="truncate">{origin.label}</span>
      </ChainPropertyLink>
    </ChainProperty>
  );
}
