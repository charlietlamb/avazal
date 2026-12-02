import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { UserIcon } from "@phosphor-icons/react";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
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
        render={
          <ComposeChip
            aria-label="Who it's for"
            className="shrink-0"
            data-design="scope-menu"
            empty={false}
            icon={<UserIcon />}
          >
            {SCOPE_LABEL[scope]}
          </ComposeChip>
        }
      />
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
