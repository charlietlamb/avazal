import { IconButton } from "@/ledger/components/controls/icon-button";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { useInboxLinkChain } from "@/ledger/features/inbox/use-inbox-link-chain";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxLinkChain({ view }: { readonly view: InboxDetailView }) {
  const { chains, link } = useInboxLinkChain(view);
  if (link === undefined) {
    return null;
  }
  return (
    <Menu>
      <Menu.Trigger
        render={
          <IconButton
            aria-label="Link to a chain"
            className="-ml-2 size-6 text-icon"
            glyph={plusGlyph}
            size={14}
          />
        }
      />
      <Menu.Popup>
        {chains.map((chain) => (
          <Menu.Item key={chain.id} onClick={() => link(chain)}>
            {chain.kind === undefined ? null : (
              <SourceIcon kind={chain.kind} size={14} />
            )}
            <span className="font-medium text-ink">{chain.key}</span>
            <span className="truncate text-ink-muted">{chain.title}</span>
          </Menu.Item>
        ))}
      </Menu.Popup>
    </Menu>
  );
}
