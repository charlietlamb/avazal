import { Kbd } from "@avazal/ui/components/kbd";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Chain } from "@/ledger/api/contract/chain";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

const eventsLabel = (count: number) =>
  count === 1 ? "1 event" : `${count} events`;

export function EventChainLink({ chain }: { readonly chain: Chain }) {
  const navigate = useNavigate();
  const params = { chainId: chain.id };
  useKeymap({
    c: () => {
      navigate({ params, to: "/chains/$chainId" });
      return true;
    },
  });
  return (
    <Link
      aria-keyshortcuts="C"
      className="group flex h-10 cursor-default items-center gap-1.5 rounded-compact pr-1.5 pl-2 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 focus-visible:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
      params={params}
      to="/chains/$chainId"
    >
      <Icon className="text-icon" glyph={refLinkGlyph} size={12} />
      <TruncatedText className="max-w-32 shrink-0 font-medium text-ink-muted">
        {chain.key}
      </TruncatedText>
      <TruncatedText className="font-medium text-ink">
        {chain.title}
      </TruncatedText>
      <div className="grow basis-0" />
      <span className="shrink-0 text-ink-faint text-xs/4 tabular-nums">
        {eventsLabel(chain.items.length)}
      </span>
      <span className="grid size-4.5 shrink-0 place-items-center">
        <Icon
          className="col-start-1 row-start-1 text-ink-subtle group-hover:opacity-0 group-focus-visible:opacity-0"
          glyph={chevronRightGlyph}
          size={12}
        />
        <Kbd
          aria-hidden
          className="col-start-1 row-start-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          C
        </Kbd>
      </span>
    </Link>
  );
}
