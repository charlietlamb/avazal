import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { CheckIcon } from "@/components/chat/chat-icons";
import { READER_BAR_BUTTON } from "@/components/mail/reader/reader-bar-button";
import { useRunCommand } from "@/mail/commands/use-run-command";

export function ThreadDoneButton() {
  const run = useRunCommand();
  return (
    <IconButton
      aria-label="Done"
      className={READER_BAR_BUTTON}
      onClick={() => run("thread.done")}
    >
      <CheckIcon />
    </IconButton>
  );
}
