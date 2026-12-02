import { Button } from "@avazal/ui/components/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { CaretDownIcon } from "@phosphor-icons/react";

export function GithubDraftPicker<Value>({
  label,
  value,
  choices,
  onChange,
  disabled = false,
}: {
  readonly label: string;
  readonly value?: string | undefined;
  readonly choices: readonly { key: string; label: string; value: Value }[];
  readonly onChange: (value: Value) => void;
  readonly disabled?: boolean;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={label}
            disabled={disabled || choices.length === 0}
            size="compact-sm"
            variant="line"
          />
        }
      >
        <span className="max-w-48 truncate">{value ?? label}</span>
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {choices.map((choice) => (
          <DropdownMenuItem
            key={choice.key}
            onClick={() => onChange(choice.value)}
          >
            {choice.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
