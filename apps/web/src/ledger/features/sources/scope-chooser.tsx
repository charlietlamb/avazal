import { ScopeFooter } from "@/ledger/features/sources/scope-footer";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeList } from "@/ledger/features/sources/scope-list";
import { useScopeChoice } from "@/ledger/features/sources/use-scope-choice";

export function ScopeChooser({
  noun,
  items,
  confirmLabel,
  disabled,
  pending,
  onSave,
  onLater,
}: {
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly confirmLabel: string;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onSave: (ids: readonly string[]) => void;
  readonly onLater: () => void;
}) {
  const { chosen, toggle } = useScopeChoice(items);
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
        count={chosen.size}
        disabled={disabled || pending}
        onConfirm={() => onSave([...chosen])}
        onLater={onLater}
        total={items.length}
      />
    </>
  );
}
