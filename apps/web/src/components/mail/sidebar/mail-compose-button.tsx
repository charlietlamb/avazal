import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { KbdKeys } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { ComposeIcon } from "@/components/icons/app-icons";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";
import { useRunCommand } from "@/mail/commands/use-run-command";

export function MailComposeButton() {
  const run = useRunCommand();
  const keys = useFirstKeysOf(["compose.open"]);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <IconButton
            aria-label="New email"
            className="[&_svg]:size-4"
            data-design="nav-compose"
            look="header"
            onClick={() => run("compose.open")}
          />
        }
      >
        <ComposeIcon />
      </TooltipTrigger>
      <TooltipContent>
        New email
        <KbdKeys keys={keys} />
      </TooltipContent>
    </Tooltip>
  );
}
