import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { KbdKeys } from "@avazal/ui/components/kbd";
import { ReaderHeader } from "@/components/mail/reader/reader-header";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";
import { useRunCommand } from "@/mail/commands/use-run-command";

export function ComposeMissing() {
  const run = useRunCommand();
  const composeKeys = useFirstKeysOf(["compose.open"]);
  return (
    <>
      <ReaderHeader />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-12">
        <EmptyState variant="pane">
          <EmptyState.Title>This draft is gone</EmptyState.Title>
          <EmptyState.Description>
            It was sent or discarded. Start a new message, or pick one from
            Drafts.
          </EmptyState.Description>
        </EmptyState>
        <Button onClick={() => run("compose.open")} size="mail" variant="line">
          Compose
          <KbdKeys keys={composeKeys} />
        </Button>
      </div>
    </>
  );
}
