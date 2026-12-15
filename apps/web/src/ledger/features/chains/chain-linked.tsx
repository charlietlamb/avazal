import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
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
  const [initial] = useState(() => new Set(links.map(({ id }) => id)));
  const shown =
    expanded || links.length - SHOWN <= 1
      ? links
      : links.filter((link, index) => index < SHOWN || !initial.has(link.id));
  const hidden = links.length - shown.length;
  if (links.length === 0) {
    return null;
  }
  return (
    <AsideSection className="pt-5" count={links.length} label="Linked">
      {shown.map((link) => (
        <ChainLinkRow
          className={cn(
            !initial.has(link.id) && [ENTER_MOTION, "starting:-translate-y-1"]
          )}
          key={link.id}
          link={link}
        />
      ))}
      {hidden > 0 && (
        <button
          className="-mx-2 flex h-8 items-center rounded-compact pr-2 pl-7.5 text-ink-faint text-label/4.5 outline-none hover:bg-alpha-4 hover:text-ink focus-visible:bg-alpha-4"
          onClick={() => setExpanded(true)}
          type="button"
        >
          {`Show ${hidden} more`}
        </button>
      )}
    </AsideSection>
  );
}
