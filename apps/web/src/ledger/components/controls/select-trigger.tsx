import { cn } from "@avazal/ui/lib/utils";
import { Select as BaseSelect } from "@base-ui/react/select";
import type { ReactNode } from "react";
import { RAISED_SURFACE } from "@/ledger/components/controls/raised-surface";
import { chevronDownGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const VARIANT = {
  outline:
    "h-7 rounded-compact text-ink-secondary shadow-[inset_0_0_0_1px_var(--color-line-strong)]",
  raised: cn("h-8 rounded-md pr-2.5 pl-3 text-ink", RAISED_SURFACE),
  ghost:
    "h-6.5 w-auto rounded-compact px-2 font-medium text-ink-muted text-xs/4 [&_svg]:size-2.75",
} as const;

export type SelectTriggerVariant = keyof typeof VARIANT;

export function SelectTrigger({
  variant = "outline",
  placeholder,
  className,
  children,
  ...props
}: Omit<BaseSelect.Trigger.Props, "children"> & {
  readonly children?: ReactNode;
  readonly placeholder?: string;
  readonly variant?: SelectTriggerVariant;
}) {
  return (
    <BaseSelect.Trigger
      className={cn(
        "flex w-28 shrink-0 cursor-default items-center gap-1.5 pr-2 pl-2.5 text-label/4.5 outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--color-edge-focused)]",
        VARIANT[variant],
        className
      )}
      {...props}
    >
      <BaseSelect.Value
        className="min-w-0 grow basis-0 truncate text-left data-placeholder:text-ink-faint"
        placeholder={placeholder}
      >
        {children}
      </BaseSelect.Value>
      <BaseSelect.Icon className="flex text-icon">
        <Icon glyph={chevronDownGlyph} size={12} />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  );
}
