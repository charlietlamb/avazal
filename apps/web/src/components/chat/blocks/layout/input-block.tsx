import { Label } from "@avazal/ui/components/ui/label";
import { cn } from "@avazal/ui/lib/utils";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { ControlView } from "@/components/chat/controls/control-view";

const FIELD_LABEL = "font-semibold text-ink-muted text-xs leading-5";

export function InputBlock({ block, id }: BlockProps<"input">) {
  const label = block.optional ? `${block.label} (optional)` : block.label;
  const inline =
    block.control.kind === "choices" && block.control.style === "radios";
  return (
    <div
      className={cn(
        "flex w-105 max-w-full pt-1",
        inline ? "items-center gap-4" : "flex-col gap-1.5"
      )}
    >
      {inline ? (
        <span className={FIELD_LABEL}>{label}</span>
      ) : (
        <Label className="text-ink">{label}</Label>
      )}
      <ControlView control={block.control} id={id} label={label} />
      {block.hint === null ? null : (
        <span className="text-ink-faint text-xs">{block.hint}</span>
      )}
    </div>
  );
}
