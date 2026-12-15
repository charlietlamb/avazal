import type { ReactNode } from "react";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function ChainPropertyLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) {
  return (
    <a
      className="group -mx-1.5 flex h-7 min-w-0 items-center gap-2 rounded-compact px-1.5 text-ink text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {children}
      <Icon
        className="shrink-0 text-icon group-hover:text-ink"
        glyph={externalGlyph}
        size={12}
      />
    </a>
  );
}
