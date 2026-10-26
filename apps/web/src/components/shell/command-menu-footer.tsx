const HINTS: readonly string[] = ["↑↓ to move", "↵ to open", "⌘↵ in new tab"];

export function CommandMenuFooter() {
  return (
    <footer className="flex h-9 shrink-0 items-center gap-4 border-border-subtle border-t px-4 text-ink-subtle text-xs leading-4">
      {HINTS.map((hint) => (
        <span key={hint}>{hint}</span>
      ))}
    </footer>
  );
}
