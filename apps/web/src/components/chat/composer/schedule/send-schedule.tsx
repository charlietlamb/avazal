import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";
import type { SendSize } from "@/components/chat/composer/toolbar/send-button";
import { SendLaterMenu } from "@/components/mail/sending/send-later-menu";
import type { MenuControl } from "@/mail/sending/schedule/use-send-later";

const DIVIDER: Readonly<Record<SendSize, string>> = {
  sm: "h-3 w-px",
  md: "h-4 w-hairline bg-primary-foreground/30",
};

const CHEVRON: Readonly<Record<SendSize, string>> = {
  sm: "h-6 w-5.5 rounded-r-sm",
  md: "h-7 w-6.5 rounded-r-control [&_svg]:size-3",
};

export function SendSchedule({
  control,
  disabled,
  heading,
  initialPicking,
  onPick,
  size = "sm",
}: {
  readonly control: MenuControl;
  readonly disabled: boolean;
  readonly heading: string;
  readonly initialPicking?: boolean;
  readonly onPick: (at: Date) => void;
  readonly size?: SendSize;
}) {
  return (
    <>
      <span
        className={cn(
          "shrink-0",
          DIVIDER[size],
          size === "sm" && (disabled ? "bg-border" : "bg-brand-key")
        )}
      />
      <SendLaterMenu
        control={control}
        disabled={disabled}
        heading={heading}
        initialPicking={initialPicking}
        onPick={onPick}
        trigger={
          <button
            aria-label="Schedule message"
            className={cn(
              `flex items-center justify-center outline-none ${FOCUS_RING} disabled:cursor-default aria-expanded:bg-primary-foreground/12`,
              CHEVRON[size]
            )}
            onMouseDown={keepFocus}
            type="button"
          >
            <CaretDownIcon strokeWidth="1.6" />
          </button>
        }
      />
    </>
  );
}
