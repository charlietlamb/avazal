import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import type { ChainOrigin } from "@/ledger/features/chains/chain-origin";

const KEY = "font-medium text-ink-muted text-label/4.5";

export function ChainKey({
  origin,
  children,
}: {
  readonly origin: ChainOrigin | undefined;
  readonly children: string;
}) {
  if (origin === undefined) {
    return <div className={KEY}>{children}</div>;
  }
  return (
    <a
      aria-label={`${children}, ${origin.label}`}
      className="group -mx-1 flex items-center gap-0.5 rounded-[5px] px-1 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      href={origin.url}
      rel="noreferrer"
      target="_blank"
      title={origin.label}
    >
      <span className={KEY}>{children}</span>
      <Icon
        className="text-icon opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        glyph={externalGlyph}
        size={12}
      />
    </a>
  );
}
