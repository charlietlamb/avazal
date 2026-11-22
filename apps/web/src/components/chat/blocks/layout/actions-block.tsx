import { isButton } from "@/chat/app-content/app-content";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { ButtonsOverflow } from "@/components/chat/controls/buttons-overflow";
import { ControlView } from "@/components/chat/controls/control-view";

const SHOWN = 3;

export function ActionsBlock({ block, id }: BlockProps<"actions">) {
  const keyed = block.controls.map((control, index) => ({
    control,
    id: `${id}:${index}`,
  }));
  const rest = keyed.slice(SHOWN);
  const folded =
    rest.length > 1 && rest.every(({ control }) => isButton(control))
      ? rest.flatMap(({ control, id: key }) =>
          isButton(control) ? [{ button: control.button, id: key }] : []
        )
      : [];
  const shown = folded.length === 0 ? keyed : keyed.slice(0, SHOWN);
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      data-app-block="actions"
    >
      {shown.map(({ control, id: key }) => (
        <ControlView control={control} id={key} key={key} />
      ))}
      {folded.length === 0 ? null : <ButtonsOverflow buttons={folded} />}
    </div>
  );
}
