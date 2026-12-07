import { useState } from "react";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { ChainLinkRow } from "@/ledger/features/chains/chain-link-row";
import type { ChainLink } from "@/ledger/features/chains/chain-links";

const SHOWN = 6;

export function ChainLinked({
  links,
}: {
  readonly links: readonly ChainLink[];
}) {
  const [expanded, setExpanded] = useState(false);
  const hidden = links.length - SHOWN;
  const shown = expanded || hidden <= 1 ? links : links.slice(0, SHOWN);
  if (links.length === 0) {
    return null;
  }
  return (
    <AsideSection className="pt-5" count={links.length} label="Linked">
      {shown.map((link) => (
        <ChainLinkRow key={link.id} link={link} />
      ))}
      {shown.length < links.length && (
        <button
          className="-mx-2 flex h-8 items-center rounded-[7px] pr-2 pl-7.5 text-ink-faint text-label/4.5 outline-none hover:bg-alpha-4 hover:text-ink focus-visible:bg-alpha-4"
          onClick={() => setExpanded(true)}
          type="button"
        >
          {`Show ${hidden} more`}
        </button>
      )}
    </AsideSection>
  );
}
