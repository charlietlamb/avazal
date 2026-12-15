import { DEFAULT_BRANCH } from "@avazal/ledger/schema/github-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  closeGlyph,
  plusGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { GitHubScopeChipRow } from "@/ledger/features/sources/github-scope-chip-row";
import {
  CHIP_BASE,
  CHIP_OFF,
  CHIP_ON,
  ScopeChip,
} from "@/ledger/features/sources/scope-chip";

const BRANCH = /^[^\s~^:?[\\]{1,100}$/;

export function GitHubBranchChips({
  branches,
  disabled,
  onChange,
}: {
  readonly branches: readonly string[];
  readonly disabled: boolean;
  readonly onChange: (branches: readonly string[]) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const onDefault = branches.includes(DEFAULT_BRANCH);
  const patterns = branches.filter((branch) => branch !== DEFAULT_BRANCH);
  const remove = (pattern: string) =>
    onChange(branches.filter((branch) => branch !== pattern));
  const commit = () => {
    const pattern = draft?.trim() ?? "";
    setDraft(undefined);
    if (BRANCH.test(pattern) && !branches.includes(pattern)) {
      onChange([...branches, pattern]);
    }
  };
  return (
    <GitHubScopeChipRow>
      <ScopeChip
        disabled={disabled || (onDefault && patterns.length === 0)}
        onClick={() =>
          onChange(onDefault ? patterns : [DEFAULT_BRANCH, ...patterns])
        }
        pressed={onDefault}
      >
        Default branch
      </ScopeChip>
      {patterns.map((pattern) => (
        <div className={cn(CHIP_BASE, CHIP_ON, "pr-1 font-mono")} key={pattern}>
          {pattern}
          <button
            aria-label={`Stop recording ${pattern}`}
            className="flex size-4 cursor-default items-center justify-center rounded-xs text-icon outline-none hover:bg-alpha-8 focus-visible:bg-alpha-8"
            disabled={disabled || (!onDefault && patterns.length === 1)}
            onClick={() => remove(pattern)}
            type="button"
          >
            <Icon glyph={closeGlyph} size={12} />
          </button>
        </div>
      ))}
      {draft === undefined ? (
        <button
          className={cn(CHIP_BASE, CHIP_OFF, "gap-1")}
          disabled={disabled || branches.length >= 20}
          onClick={() => setDraft("")}
          type="button"
        >
          <Icon className="text-icon" glyph={plusGlyph} size={10} />
          Add branch
        </button>
      ) : (
        <input
          aria-label="Branch or pattern"
          autoFocus
          className={cn(
            CHIP_BASE,
            CHIP_OFF,
            "w-36 bg-transparent font-mono text-ink placeholder:font-sans placeholder:text-ink-faint"
          )}
          onBlur={commit}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commit();
            }
            if (event.key === "Escape") {
              event.stopPropagation();
              setDraft(undefined);
            }
          }}
          placeholder="release/*"
          value={draft}
        />
      )}
    </GitHubScopeChipRow>
  );
}
