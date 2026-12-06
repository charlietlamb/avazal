import { Link } from "@tanstack/react-router";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type {
  InboxChip,
  InboxDetailView,
} from "@/ledger/queries/compose-inbox-detail";

export function InboxChainChip({
  chip,
  view,
}: {
  readonly chip: InboxChip;
  readonly view: InboxDetailView;
}) {
  const chainId = view.item.chain?.id;
  if (chainId === undefined) {
    return null;
  }
  return (
    <Link
      className="flex h-6 shrink-0 cursor-default items-center gap-1.5 rounded-sm bg-alpha-4 px-2 font-medium text-ink-secondary text-xs/4 outline-none hover:bg-alpha-8 focus-visible:bg-alpha-8"
      params={{ chainId }}
      to="/chains/$chainId"
    >
      {chip.kind === undefined ? null : (
        <SourceIcon className="text-ink" kind={chip.kind} size={12} />
      )}
      {chip.label}
    </Link>
  );
}
