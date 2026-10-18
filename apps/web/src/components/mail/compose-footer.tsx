import { Button } from "@avazal/ui/components/button";
import { PaperclipIcon } from "@phosphor-icons/react";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { useRunCommand } from "@/mail/use-run-command";

export function ComposeFooter({ canSend }: { readonly canSend: boolean }) {
  const run = useRunCommand();
  return (
    <footer className="flex shrink-0 items-center justify-between pt-3 pr-[120px] pb-5 pl-10">
      <div className="flex items-center gap-1.5">
        <Button
          className="pr-2 pl-3"
          disabled={!canSend}
          onClick={() => run("draft.send")}
          size="mail"
          variant="brand"
        >
          Send
          <span className="font-normal text-[11px] text-brand-key-foreground leading-3">
            {keyGlyphs(keysFor("draft.send")).join("")}
          </span>
        </Button>
        <Button disabled size="mail" variant="line">
          Send later
        </Button>
      </div>
      <div className="flex items-center gap-3.5">
        <Button
          className="h-auto px-0 text-ink-faint text-xs hover:text-ink-secondary"
          onClick={() => run("draft.rewrite")}
          size="mail"
          variant="quiet"
        >
          Finish in my voice {keyGlyphs(keysFor("draft.rewrite")).join("")}
        </Button>
        <Button
          aria-label="Attach a file"
          className="text-ink-muted"
          disabled
          size="mail-icon"
          variant="ghost"
        >
          <PaperclipIcon />
        </Button>
      </div>
    </footer>
  );
}
