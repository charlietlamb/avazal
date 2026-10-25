import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@/components/chat/composer/composer-icons";
import { SendLaterMenu } from "@/components/mail/send-later-menu";
import type { MenuControl } from "@/mail/use-send-later";

export function SendSplitButton({
  label = "Send",
  menu,
  onSchedule,
  onSend,
  picking,
  ready,
}: {
  readonly label?: string;
  readonly menu: MenuControl | null;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly picking: boolean;
  readonly ready: boolean;
}) {
  const mod = useMetaKeyLabel();
  return (
    <span
      className={cn(
        "flex h-6 shrink-0 items-center rounded-sm transition-colors duration-150",
        ready
          ? "bg-brand text-primary-foreground"
          : "bg-disabled text-disabled-foreground"
      )}
      data-ready={ready ? "" : undefined}
    >
      <button
        aria-keyshortcuts="Enter"
        className="flex h-6 items-center gap-1.5 rounded-l-sm px-2 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default"
        disabled={!ready}
        onClick={onSend}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        {label}
        <kbd
          aria-hidden
          className={cn(
            "font-medium font-sans text-2xs",
            ready ? "text-brand-key-foreground" : "text-disabled-key"
          )}
        >
          {mod === "⌘" ? "⌘↵" : "Ctrl ↵"}
        </kbd>
      </button>
      {menu === null ? null : (
        <>
          <span
            className={cn(
              "h-3 w-px shrink-0",
              ready ? "bg-brand-key" : "bg-border"
            )}
          />
          <SendLaterMenu
            control={menu}
            disabled={!ready}
            heading="Schedule message"
            initialPicking={picking}
            onPick={onSchedule}
            trigger={
              <button
                aria-label="Schedule message"
                className="flex h-6 w-5.5 items-center justify-center rounded-r-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default [&_svg]:opacity-80"
                onMouseDown={(event) => event.preventDefault()}
                type="button"
              >
                <CaretDownIcon strokeWidth="1.6" />
              </button>
            }
          />
        </>
      )}
    </span>
  );
}
