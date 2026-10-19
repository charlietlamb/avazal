import { Button } from "@avazal/ui/components/button";
import { EnvelopeOpenIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { labelFor } from "@/mail/keymap";
import { useRunCommand } from "@/mail/use-run-command";

const TOGGLES = {
  read: {
    command: "thread.read",
    shortcut: "Shift+I",
    Icon: EnvelopeOpenIcon,
  },
  unread: {
    command: "thread.unread",
    shortcut: "Shift+U",
    Icon: EnvelopeSimpleIcon,
  },
} as const;

export function ReadToggleButton({ unread }: { readonly unread: boolean }) {
  const run = useRunCommand();
  const { command, shortcut, Icon } = TOGGLES[unread ? "read" : "unread"];
  return (
    <Button
      aria-keyshortcuts={shortcut}
      aria-label={labelFor(command)}
      onClick={() => run(command)}
      size="mail-icon"
      variant="ghost"
    >
      <Icon />
    </Button>
  );
}
