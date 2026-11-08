import type { ControlProps } from "@/components/chat/controls/control-props";
import { ThumbImage } from "@/components/chat/media/thumb-image";

export function ImageControl({ control }: ControlProps<"image">) {
  return (
    <ThumbImage
      alt={control.alt}
      className="size-18 rounded-md"
      size={72}
      src={control.url}
    />
  );
}
