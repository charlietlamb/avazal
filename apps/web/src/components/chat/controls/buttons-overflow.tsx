import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { AppButton } from "@/chat/app-content/app-content";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import { DotsIcon } from "@/components/chat/chat-icons";
import { OVERFLOW_TRIGGER } from "@/components/chat/controls/overflow-control";

export interface FoldedButton {
  readonly button: AppButton;
  readonly id: string;
}

export function ButtonsOverflow({
  buttons,
}: {
  readonly buttons: readonly FoldedButton[];
}) {
  const scope = useActionScope();
  const press = ({ button, id }: FoldedButton) => {
    if (button.url !== null) {
      window.open(button.url, "_blank", "noopener,noreferrer");
      return;
    }
    scope.run(id, button.action, button.confirm);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More actions"
        className={OVERFLOW_TRIGGER}
        disabled={scope.pending !== null}
      >
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-50">
        {buttons.map((folded) => (
          <DropdownMenuItem
            className="justify-between"
            key={folded.id}
            onClick={() => press(folded)}
          >
            {folded.button.label}
            {folded.button.url === null && scope.mode !== "provider" ? null : (
              <span className="text-ink-subtle text-xs">↗</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
