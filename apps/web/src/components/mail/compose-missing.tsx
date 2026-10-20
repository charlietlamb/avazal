import { Button } from "@avazal/ui/components/button";
import { PaneMessage } from "@/components/layout/pane-message";
import { KeyTiles } from "@/components/mail/key-tiles";
import { ReaderHeader } from "@/components/mail/reader-header";
import { keysFor } from "@/mail/keymap";
import { useRunCommand } from "@/mail/use-run-command";

export function ComposeMissing() {
  const run = useRunCommand();
  return (
    <>
      <ReaderHeader />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-12">
        <PaneMessage
          description="It was sent or discarded. Start a new message, or pick one from Drafts."
          title="This draft is gone"
        />
        <Button onClick={() => run("compose.open")} size="mail" variant="line">
          Compose
          <KeyTiles keys={[keysFor("compose.open")]} />
        </Button>
      </div>
    </>
  );
}
