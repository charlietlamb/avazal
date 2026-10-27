import { BlockButton } from "@/components/chat/block-button";
import type { ControlProps } from "@/components/chat/controls/control-props";

export function ButtonControl({ control, id }: ControlProps<"button">) {
  return <BlockButton button={control.button} id={id} />;
}
