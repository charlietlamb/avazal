import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { ChainOrigin } from "@/ledger/features/chains/chain-origin";
import { ChainProperty } from "@/ledger/features/chains/chain-property";

export function ChainOriginProperty({
  origin,
}: {
  readonly origin: ChainOrigin;
}) {
  return (
    <ChainProperty label="Source">
      <a
        className="group -mx-1.5 flex h-7 min-w-0 items-center gap-2 rounded-[7px] px-1.5 text-ink text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        href={origin.url}
        rel="noreferrer"
        target="_blank"
      >
        {origin.kind ? <SourceIcon kind={origin.kind} size={14} /> : null}
        <span className="truncate">{origin.label}</span>
        <Icon
          className="shrink-0 text-icon group-hover:text-ink"
          glyph={externalGlyph}
          size={12}
        />
      </a>
    </ChainProperty>
  );
}
