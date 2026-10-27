import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CODE_LANGUAGES, languageLabel } from "@/chat/composer/editor-commands";
import {
  CaretDownIcon,
  CodeBlockIcon,
  TickIcon,
} from "@/components/chat/composer/composer-icons";
import {
  COMPOSER_HEADING,
  COMPOSER_ROW,
} from "@/components/chat/composer/composer-styles";

export function CodeLanguageMenu({
  language,
  onOpenChange,
  onPick,
  open,
}: {
  readonly language: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onPick: (language: string | null) => void;
  readonly open: boolean;
}) {
  return (
    <DropdownMenu onOpenChange={onOpenChange} open={open}>
      <DropdownMenuTrigger
        aria-label="Code block language"
        className={`flex h-7 items-center gap-1 rounded-item bg-chip px-1.5 font-medium text-ink text-xs leading-4 outline-none ${FOCUS_RING} [&_svg:last-child]:text-icon`}
        onMouseDown={(event) => event.preventDefault()}
      >
        <CodeBlockIcon />
        {languageLabel(language)}
        <CaretDownIcon strokeWidth="1.6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn("w-45", FLOATING_PANEL)}
        finalFocus={false}
        sideOffset={8}
      >
        <DropdownMenuGroup>
          <p className={COMPOSER_HEADING}>Code block language</p>
          {CODE_LANGUAGES.map((option) => {
            const current = option.value === language;
            return (
              <DropdownMenuItem
                className={cn(COMPOSER_ROW, current && "bg-chip text-ink")}
                key={option.label}
                onClick={() => onPick(option.value)}
              >
                <span className="flex w-3.5 shrink-0 justify-center">
                  {current ? <TickIcon className="text-ink" /> : null}
                </span>
                <span className="flex-1">{option.label}</span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
