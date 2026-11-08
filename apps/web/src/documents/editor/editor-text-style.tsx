import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FLOATING_BAR_LABEL_BUTTON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  CaretDownIcon,
  CheckIcon,
  TextHOneIcon,
  TextHThreeIcon,
  TextHTwoIcon,
  TextTIcon,
} from "@phosphor-icons/react";

const styles = [
  { value: "text", label: "Text", icon: TextTIcon },
  { value: "1", label: "Heading 1", icon: TextHOneIcon },
  { value: "2", label: "Heading 2", icon: TextHTwoIcon },
  { value: "3", label: "Heading 3", icon: TextHThreeIcon },
];

export function EditorTextStyle({
  value,
  onChange,
  onClose,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onClose: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label="Text style"
            className={cn(
              FLOATING_BAR_LABEL_BUTTON,
              "min-w-19 justify-between gap-1 px-2 font-normal"
            )}
            data-text-style=""
            type="button"
          />
        }
      >
        {value === "text" ? "Text" : `H${value}`}
        <CaretDownIcon aria-hidden="true" className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="min-w-44"
        finalFocus={() => {
          onClose();
          return false;
        }}
      >
        {styles.map(({ value: next, label, icon: Icon }) => (
          <DropdownMenuItem key={next} onClick={() => onChange(next)}>
            <Icon aria-hidden="true" />
            <span className="flex-1">{label}</span>
            {value === next ? (
              <CheckIcon aria-label="Current style" className="size-3.5" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
