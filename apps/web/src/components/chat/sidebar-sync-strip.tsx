import { SyncBar } from "@/components/chat/sync-bar";

export function SidebarSyncStrip({ percent }: { readonly percent: number }) {
  return (
    <div
      className="flex shrink-0 items-center gap-2 px-4 pt-0.5 pb-2.5"
      data-design="sidebar-sync-strip"
    >
      <SyncBar percent={percent} />
      <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
        Syncing {percent}%
      </span>
    </div>
  );
}
