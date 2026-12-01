import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { SCOPE_LABEL } from "@/triggers/trigger-list";

const HINT: Readonly<Record<TriggerScope, string>> = {
  personal: "Only you see it",
  team: "Admins manage it",
};

const SCOPES: readonly TriggerScope[] = ["personal", "team"];

export function ScopeMenu({
  admin,
  onChange,
  scope,
}: {
  readonly admin: boolean;
  readonly onChange: (scope: TriggerScope) => void;
  readonly scope: TriggerScope;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Who it's for"
        className={cn(
          "flex h-6.5 shrink-0 items-center gap-1.5 rounded-row px-2 text-ink-muted text-label outline-none hover:bg-alpha-4 hover:text-ink-secondary aria-expanded:bg-alpha-8",
          FOCUS_RING
        )}
        data-design="scope-menu"
      >
        {SCOPE_LABEL[scope]}
        <CaretDownIcon className="size-2.5 text-ink-faint" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {SCOPES.map((option) => (
          <DropdownMenuItem
            disabled={option === "team" && !admin}
            key={option}
            onClick={() => onChange(option)}
          >
            {SCOPE_LABEL[option]}
            <span className={MENU_HINT}>
              {option === "team" && !admin ? "Needs an admin" : HINT[option]}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
