import { Button } from "@avazal/ui/components/button";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { cn } from "../lib/utils";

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
  const { copied, copy } = useCopy();
  const Glyph = copied ? CheckIcon : CopyIcon;

  return (
    <Button
      aria-label={label}
      className={cn(
        size === "inline" && "text-icon hover:text-ink-secondary",
        className
      )}
      onClick={() => copy(value)}
      size={size === "inline" ? "icon-xs" : "icon-sm"}
      type="button"
      variant="bare"
    >
      <Glyph />
    </Button>
  );
}
