import { cn } from "@avazal/ui/lib/utils";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";

export function SourceOption({
  source,
  selected,
  onSelect,
}: {
  readonly source: { readonly kind: SourceKind; readonly name: string };
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <button
      aria-pressed={selected}
      className={cn(
        "flex w-31 shrink-0 flex-col gap-3 rounded-lg p-3 text-left shadow-[inset_0_0_0_0.5px_var(--color-border)] outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--color-edge)]",
        selected ? "bg-selected" : "bg-alpha-4 hover:bg-alpha-8"
      )}
      onClick={onSelect}
      type="button"
    >
      <SourceTile kind={source.kind} size={32} />
      <div className="font-medium text-ink text-label/4.5">{source.name}</div>
    </button>
  );
}
