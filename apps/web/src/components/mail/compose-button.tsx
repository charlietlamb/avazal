import { Button } from "@avazal/ui/components/button";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { KeyTiles } from "@/components/mail/key-tiles";
import { keysFor } from "@/mail/keymap";
import { useRunCommand } from "@/mail/use-run-command";

export function ComposeButton() {
  const run = useRunCommand();
  return (
    <Button
      className="justify-between"
      onClick={() => run("compose.open")}
      size="mail"
      variant="line"
    >
      <span className="flex items-center gap-2">
        <PencilSimpleIcon />
        Compose
      </span>
      <KeyTiles keys={[keysFor("compose.open")]} variant="muted" />
    </Button>
  );
}
