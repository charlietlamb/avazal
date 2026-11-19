import type { BlockProps } from "@/components/chat/blocks/block-props";
import { ControlView } from "@/components/chat/controls/control-view";

export function ActionsBlock({ block, id }: BlockProps<"actions">) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-app-block="actions">
      {block.controls.map((control, index) => (
        <ControlView
          control={control}
          id={`${id}:${index}`}
          key={`control:${index}`}
        />
      ))}
    </div>
  );
}
