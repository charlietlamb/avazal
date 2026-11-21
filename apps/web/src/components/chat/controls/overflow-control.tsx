import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { SOFT_FILL } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { AppOption } from "@/chat/app-content/app-content";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import { DotsIcon } from "@/components/chat/chat-icons";
import type { ControlProps } from "@/components/chat/controls/control-props";
import { withValue } from "@/components/chat/controls/with-value";

export const OVERFLOW_TRIGGER = cn(
  SOFT_FILL,
  `flex size-6.5 shrink-0 items-center justify-center rounded-control text-icon outline-none ${FOCUS_RING} data-popup-open:bg-alpha-8 data-popup-open:text-ink [&_svg]:size-3.5`
);

export function OverflowControl({ control, id }: ControlProps<"overflow">) {
  const scope = useActionScope();
  const pick = (option: AppOption) => {
    if (option.url !== null) {
      window.open(option.url, "_blank", "noopener,noreferrer");
      return;
    }
    scope.run(id, withValue(control.action, option.value), control.confirm);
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
        {control.options.map((option) => (
          <DropdownMenuItem
            className="justify-between"
            key={option.value}
            onClick={() => pick(option)}
          >
            {option.label}
            {option.url === null ? null : (
              <span className="text-ink-subtle text-xs">↗</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
