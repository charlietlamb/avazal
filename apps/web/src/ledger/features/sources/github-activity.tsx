import type { GithubScope } from "@avazal/ledger/schema/github-scope";
import { useState } from "react";
import { GitHubActionChips } from "@/ledger/features/sources/github-action-chips";
import { GitHubBranchChips } from "@/ledger/features/sources/github-branch-chips";
import {
  FAMILIES,
  familySummary,
  type GitHubFamily,
} from "@/ledger/features/sources/github-families";
import { GitHubFamilyRow } from "@/ledger/features/sources/github-family-row";

export function GitHubActivity({
  scope,
  disabled,
  onChange,
}: {
  readonly scope: GithubScope;
  readonly disabled: boolean;
  readonly onChange: (scope: GithubScope) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<GitHubFamily>>(
    () => new Set(["pulls", "pushes"])
  );
  const toggleOpen = (family: GitHubFamily, next: boolean) =>
    setOpen((current) => {
      const updated = new Set(current);
      if (next) {
        updated.add(family);
      } else {
        updated.delete(family);
      }
      return updated;
    });
  return (
    <div className="flex flex-col gap-0.5">
      {FAMILIES.map((family) => (
        <GitHubFamilyRow
          disabled={disabled}
          enabled={scope[family.key].enabled}
          family={family}
          key={family.key}
          onEnabledChange={(enabled) =>
            onChange({
              ...scope,
              [family.key]: { ...scope[family.key], enabled },
            })
          }
          onOpenChange={(next) => toggleOpen(family.key, next)}
          open={open.has(family.key)}
          summary={familySummary(scope, family.key)}
        >
          {family.key === "pushes" ? (
            <GitHubBranchChips
              branches={scope.pushes.branches}
              disabled={disabled}
              onChange={(branches) =>
                onChange({ ...scope, pushes: { ...scope.pushes, branches } })
              }
            />
          ) : (
            <GitHubActionChips
              actions={scope[family.key].actions}
              disabled={disabled}
              family={family.key}
              onChange={(actions) =>
                onChange({
                  ...scope,
                  [family.key]: { ...scope[family.key], actions },
                })
              }
            />
          )}
        </GitHubFamilyRow>
      ))}
    </div>
  );
}
