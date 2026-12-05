import {
  GITHUB_FAMILY_ACTIONS,
  type GithubActionFamily,
} from "@avazal/ledger/schema/github-scope";
import { ACTION_LABELS } from "@/ledger/features/sources/github-families";
import { ScopeChip } from "@/ledger/features/sources/scope-chip";

export function GitHubActionChips<F extends GithubActionFamily>({
  family,
  actions,
  disabled,
  onChange,
}: {
  readonly family: F;
  readonly actions: readonly string[];
  readonly disabled: boolean;
  readonly onChange: (actions: readonly string[]) => void;
}) {
  const labels: Readonly<Record<string, string>> = ACTION_LABELS[family];
  return (
    <div className="flex flex-wrap gap-1.5 pt-0.5 pr-2 pb-2.5 pl-8">
      {GITHUB_FAMILY_ACTIONS[family].map((action) => {
        const pressed = actions.includes(action);
        return (
          <ScopeChip
            disabled={disabled || (pressed && actions.length === 1)}
            key={action}
            onClick={() =>
              onChange(
                pressed
                  ? actions.filter((chosen) => chosen !== action)
                  : GITHUB_FAMILY_ACTIONS[family].filter(
                      (known) => known === action || actions.includes(known)
                    )
              )
            }
            pressed={pressed}
          >
            {labels[action]}
          </ScopeChip>
        );
      })}
    </div>
  );
}
