export function SidebarSyncStrip({ percent }: { readonly percent: number }) {
  return (
    <div
      className="flex shrink-0 items-center gap-2 px-4 pt-0.5 pb-2.5"
      data-design="sidebar-sync-strip"
    >
      <div className="h-0.75 flex-1 overflow-hidden rounded-2xs bg-border">
        <div
          className="h-0.75 origin-left rounded-2xs bg-ink transition-transform"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
        Syncing {percent}%
      </span>
    </div>
  );
}
