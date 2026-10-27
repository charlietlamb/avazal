export function ComposerDropOverlay() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg border-brand/60 border-medium border-dashed bg-panel/92 font-medium text-ink-secondary text-label"
    >
      Drop files to attach
    </div>
  );
}
