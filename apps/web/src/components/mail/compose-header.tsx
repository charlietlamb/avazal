import { Kbd } from "@avazal/ui/components/ui/kbd";
import { useRunCommand } from "@/mail/use-run-command";

export function ComposeHeader() {
  const run = useRunCommand();
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-border border-b pr-3 pl-5">
      <h2 className="font-medium text-[13px] text-ink leading-4">
        New message
      </h2>
      <button
        aria-keyshortcuts="Escape"
        aria-label="Close compose"
        className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        onClick={() => run("compose.close")}
        type="button"
      >
        <Kbd variant="muted">esc</Kbd>
      </button>
    </header>
  );
}
