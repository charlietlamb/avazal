import { Input } from "@avazal/ui/components/inputs/input";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { cn } from "@avazal/ui/lib/utils";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import type { ControlProps } from "@/components/chat/controls/control-props";

const INPUT_TYPE = {
  text: "text",
  number: "number",
  email: "email",
  url: "url",
} as const;

export function InputControl({ control, label }: ControlProps<"input">) {
  const scope = useActionScope();
  const shared = {
    "aria-label": label,
    defaultValue: control.initial ?? undefined,
    placeholder: control.placeholder ?? undefined,
    readOnly: scope.mode !== "inline",
  };
  return control.multiline ? (
    <Textarea
      {...shared}
      className="h-16 min-h-16 py-1.5 text-xs leading-4.5"
    />
  ) : (
    <Input
      {...shared}
      className={cn(control.input === "number" && "tabular-nums")}
      size="sm"
      type={INPUT_TYPE[control.input]}
    />
  );
}
