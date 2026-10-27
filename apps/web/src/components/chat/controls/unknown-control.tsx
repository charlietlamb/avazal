import type { ControlProps } from "@/components/chat/controls/control-props";

export function UnknownControl({ control }: ControlProps<"unknown">) {
  return (
    <span className="flex h-6.5 items-center rounded-sm px-2.5 text-ink-muted text-xs ring-1 ring-border ring-inset">
      {control.label}
    </span>
  );
}
