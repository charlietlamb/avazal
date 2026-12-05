import type { CatalogEntry } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { useConnectSource } from "@/ledger/features/sources/use-connect-source";

export function AvailableCard({ source }: { readonly source: CatalogEntry }) {
  const { connect, isPending } = useConnectSource();
  return (
    <div className="flex items-center gap-2.5 rounded-lg py-3.5 pr-3.5 pl-4 shadow-[inset_0_0_0_1px_var(--color-border)]">
      <SourceTile kind={source.kind} size={32} />
      <div className="font-medium text-ink text-sm/5">{source.name}</div>
      <Button
        className="ml-auto rounded-md"
        disabled={isPending}
        onClick={() => connect({ kind: source.kind, name: source.name })}
        variant="outline"
      >
        Connect
      </Button>
    </div>
  );
}
