const destination = (label: string) => {
  if (label.startsWith("Message ")) {
    return `Add to your message in ${label.slice(8)}`;
  }
  return label === "Reply…" ? "Add to your reply" : label;
};

export function ComposerDropOverlay({ label }: { readonly label: string }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 rounded-[inherit] border border-border-line bg-panel/86 dark:bg-[#1f1f21]/86"
      data-file-drop-overlay=""
    >
      <span className="font-medium text-[20px] text-foreground leading-7">
        Drop files to attach
      </span>
      <span className="text-ink-muted text-sm">{destination(label)}</span>
    </div>
  );
}
