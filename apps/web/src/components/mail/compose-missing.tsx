import { Button } from "@avazal/ui/components/button";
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
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h2 className="font-medium text-[15px] text-ink leading-5">
            This draft is gone
          </h2>
          <p className="text-[13px] text-ink-faint leading-[18px]">
            It was sent or discarded. Start a new message, or pick one from
            Drafts.
          </p>
        </div>
        <Button onClick={() => run("compose.open")} size="mail" variant="line">
          Compose
          <KeyTiles keys={[keysFor("compose.open")]} />
        </Button>
      </div>
    </>
  );
}
