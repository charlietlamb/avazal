import { ScopeFooter } from "@/ledger/features/sources/scope-footer";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeList } from "@/ledger/features/sources/scope-list";
import { bulkOf } from "@/ledger/features/sources/scope-selection";
import { useScopeChoice } from "@/ledger/features/sources/use-scope-choice";

export function ScopeChooser({
  noun,
  items,
  note,
  confirmLabel,
  active = true,
  disabled,
  pending,
  onSave,
  onLater,
}: {
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly note?: string;
  readonly confirmLabel: string;
  readonly active?: boolean;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onSave: (ids: readonly string[]) => void;
  readonly onLater: () => void;
}) {
  const { chosen, toggle } = useScopeChoice(items);
  const bulk = bulkOf(items, chosen);
  return (
    <>
      <ScopeList
        chosen={chosen}
        disabled={disabled || pending}
        items={items}
        noun={noun}
        onToggle={toggle}
      />
      <ScopeFooter
        confirmLabel={confirmLabel}
        count={bulk.picked}
        disabled={disabled || !active}
        note={note}
        onConfirm={() => onSave([...chosen])}
        onLater={onLater}
        pending={pending}
        total={bulk.total}
      />
    </>
  );
}
