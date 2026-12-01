import type { ItemChange } from "@avazal/schema/agents/runs/run";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { ListChecksIcon } from "@phosphor-icons/react";
import { useUndoChange } from "@/triggers/triggers-queries";

export function RunChanges({
  changes,
  className,
  editable,
}: {
  readonly changes: readonly ItemChange[];
  readonly className?: string;
  readonly editable: boolean;
}) {
  const undo = useUndoChange();
  return (
    <ul
      className={cn("relative flex flex-col gap-1", className)}
      data-design="run-changes"
    >
      {changes.map((change) => (
        <li
          className="flex h-6 items-center gap-2 text-ink-body text-label leading-4"
          key={change.receiptId}
        >
          <ListChecksIcon className="size-3.5 shrink-0 text-ink-faint" />
          <span
            className={cn(
              "min-w-0 truncate",
              change.undone === true && "text-ink-faint line-through"
            )}
          >
            {change.summary}
          </span>
          {change.undone === true ? (
            <span className="shrink-0 text-ink-secondary text-xs">Undone</span>
          ) : null}
          {editable && change.undone !== true ? (
            <button
              className={cn(
                buttonVariants({ size: "mail-sm", variant: "ghost" }),
                "shrink-0 px-1.5 font-medium text-ink-body"
              )}
              disabled={undo.isPending}
              onClick={() => undo.mutate(change.receiptId)}
              type="button"
            >
              Undo
            </button>
          ) : null}
        </li>
      ))}
      {undo.isError ? (
        <li className="text-destructive text-xs leading-4">
          Couldn’t undo. It may have changed since.
        </li>
      ) : null}
    </ul>
  );
}
