import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";

export function CopyButton({
  className,
  label = "Copy",
  size = "default",
  value,
}: {
  readonly className?: string;
  readonly label?: string;
  readonly size?: "default" | "inline";
  readonly value: string;
}) {
  const { copied, copy } = useCopy(value);
  const Glyph = copied ? CheckIcon : CopyIcon;

  return (
    <IconButton
      aria-label={copied ? "Copied" : label}
      className={className}
      look={size === "inline" ? "bare-xs" : "bare"}
      onClick={() => copy(value)}
      type="button"
    >
      <Glyph />
    </IconButton>
  );
}
