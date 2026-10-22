export function DropOverlay() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-xl border-2 border-brand/50 border-dashed bg-panel/90 text-ink-secondary text-sm"
    >
      Drop files to attach
    </div>
  );
}
