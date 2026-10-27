export function SyncBar({ percent }: { readonly percent: number }) {
  return (
    <div className="h-0.75 flex-1 overflow-hidden rounded-2xs bg-border">
      <div
        className="h-0.75 origin-left rounded-2xs bg-ink transition-transform"
        style={{ transform: `scaleX(${percent / 100})` }}
      />
    </div>
  );
}
