import type { Level } from "@avazal/schema/access/level";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { useShare } from "@/access/share-context";
import { levelCopy, levelsOf } from "@/access/share-levels";

const TRIGGER = {
  field:
    "h-9 rounded-control pr-2 pl-2.5 ring-1 ring-line-strong ring-inset hover:bg-selected",
  row: "h-7 w-32 justify-end rounded-item px-2 hover:bg-selected",
} as const;

export function ShareLevelMenu({
  label,
  onChange,
  onRemove,
  value,
  variant,
}: {
  readonly label: string;
  readonly onChange: (level: Level) => void;
  readonly onRemove?: () => void;
  readonly value: Level | null;
  readonly variant: keyof typeof TRIGGER;
}) {
  const { meta } = useShare();
  const ref = meta.shareRef;
  const pending = meta.change.isPending || meta.share.isPending;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className={cn(
          "flex shrink-0 items-center gap-1.5 font-medium text-label leading-4.5 outline-none disabled:opacity-60 data-popup-open:bg-selected",
          TRIGGER[variant],
          value === null ? "text-ink-faint" : "text-ink-body"
        )}
        disabled={pending}
      >
        <span className="whitespace-pre">
          {value === null ? "No access" : levelCopy(ref, value).label}
        </span>
        <CaretDownIcon aria-hidden className="size-3 text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-75">
        {levelsOf(ref).map((level) => {
          const copy = levelCopy(ref, level);
          return (
            <DropdownMenuItem
              className="h-auto items-start py-1.75"
              key={level}
              onClick={() => {
                if (level !== value) {
                  onChange(level);
                }
              }}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-ink text-label leading-4.5">
                  {copy.label}
                </span>
                <span className="text-ink-faint text-xs leading-4">
                  {copy.detail}
                </span>
              </span>
              <CheckIcon
                aria-hidden
                className={cn(
                  "mt-px size-4 text-ink",
                  level === value ? "visible" : "invisible"
                )}
              />
            </DropdownMenuItem>
          );
        })}
        {onRemove === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={onRemove}>
              Remove access
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
