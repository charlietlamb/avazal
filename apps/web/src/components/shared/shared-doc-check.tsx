import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import type { DocCheck } from "@/components/shared/shared-doc-groups";

export function SharedDocCheck({ check }: { readonly check: DocCheck }) {
  return (
    <li className="flex items-center gap-2.5">
      <span
        aria-label={check.checked ? "Done" : "Not done"}
        className={cn(
          "flex size-3.75 shrink-0 items-center justify-center rounded-[4px]",
          check.checked
            ? "bg-ink-subtle text-panel"
            : "inset-ring-[1.25px] inset-ring-ink-subtle"
        )}
        role="img"
      >
        {check.checked ? <CheckIcon size={10} weight="bold" /> : null}
      </span>
      <span
        className={cn(
          "text-title leading-6",
          check.checked ? "text-ink-faint line-through" : "text-ink-body"
        )}
      >
        {check.text}
      </span>
    </li>
  );
}
