import { percentOf, type SyncCount } from "@/chat/workspace/workspace-state";
import { SyncBar } from "@/components/chat/connect/sync-bar";

export function SidebarSyncStrip({
  count,
  label,
}: {
  readonly count: SyncCount;
  readonly label: string;
}) {
  return (
    <output
      aria-live="polite"
      className="flex shrink-0 items-center gap-2 px-4 pt-0.5 pb-2.5"
      data-design="sidebar-sync-strip"
    >
      <SyncBar percent={percentOf(count)} />
      <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
        {label} · {count.done}/{count.total}
      </span>
    </output>
  );
}
