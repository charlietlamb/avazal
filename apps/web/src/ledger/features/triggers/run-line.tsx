import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { TriggerRun } from "@/ledger/api/contract/trigger";
import {
  chainsGlyph,
  triggersGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { alertGlyph } from "@/ledger/components/icon/glyphs/trigger-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  RUN_DESCRIBE,
  type RunVariant,
} from "@/ledger/features/triggers/run-parts";
import { RunPartsView } from "@/ledger/features/triggers/run-parts-view";
import { clockTime } from "@/ledger/lib/format-time";

const CHAIN_WIDTH: Readonly<Record<RunVariant, string>> = {
  activity: "w-37.5",
  history: "w-30",
};

export function RunLine({
  run,
  variant,
  expanded = false,
}: {
  readonly expanded?: boolean;
  readonly run: TriggerRun;
  readonly variant: RunVariant;
}) {
  return (
    <div className="flex h-8.5 shrink-0 items-center px-2">
      <span
        className={cn(
          "w-13 shrink-0 font-mono text-ink-faint text-xs/4",
          expanded && "text-ink-muted"
        )}
      >
        {clockTime(run.at)}
      </span>
      <span className="flex w-7 shrink-0 items-center">
        {run.status === "failed" ? (
          <Icon className="text-destructive" glyph={alertGlyph} size={14} />
        ) : (
          <Icon className="text-icon" glyph={triggersGlyph} size={14} />
        )}
      </span>
      <div className="flex min-w-0 grow basis-0 items-center gap-1.5">
        {variant === "activity" ? (
          <span className="w-49 shrink-0 whitespace-pre font-medium text-ink text-label/4.5">
            {run.triggerName}
          </span>
        ) : null}
        <RunPartsView parts={RUN_DESCRIBE[variant][run.action](run)} />
      </div>
      <span
        className={cn(
          "flex shrink-0 items-center justify-end gap-1.5 font-medium text-ink-muted text-xs/4",
          CHAIN_WIDTH[variant]
        )}
      >
        {run.chain ? (
          <Link
            className="flex items-center gap-1.5 outline-none"
            params={{ chainId: run.chain }}
            to="/chains/$chainId"
          >
            <Icon className="text-icon" glyph={chainsGlyph} size={12} />
            {run.chain}
          </Link>
        ) : null}
      </span>
    </div>
  );
}
