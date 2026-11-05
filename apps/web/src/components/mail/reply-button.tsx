import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { ReplyIcon } from "@/components/chat/chat-icons";
import { keysFor } from "@/mail/keymap";
import { useRunCommand } from "@/mail/use-run-command";

export function ReplyButton() {
  const run = useRunCommand();
  const keys = keysFor("draft.focus");
  return (
    <div>
      <Button
        aria-keyshortcuts={keys.toUpperCase()}
        onClick={() => run("draft.focus")}
        size="mail"
        variant="line"
      >
        <ReplyIcon className="text-icon" />
        Reply
        <KbdChord aria-hidden keys={keys} />
      </Button>
    </div>
  );
}
