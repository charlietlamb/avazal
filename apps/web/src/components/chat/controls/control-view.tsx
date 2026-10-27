import type { ComponentType } from "react";
import type { AppControl } from "@/chat/app-content/app-content";
import { ButtonControl } from "@/components/chat/controls/button-control";
import { ChoicesControl } from "@/components/chat/controls/choices-control";
import type {
  ControlKind,
  ControlProps,
} from "@/components/chat/controls/control-props";
import { ImageControl } from "@/components/chat/controls/image-control";
import { InputControl } from "@/components/chat/controls/input-control";
import { OverflowControl } from "@/components/chat/controls/overflow-control";
import { PickerControl } from "@/components/chat/controls/picker-control";
import { SelectControl } from "@/components/chat/controls/select-control";
import { UnknownControl } from "@/components/chat/controls/unknown-control";

const CONTROL: {
  readonly [K in ControlKind]: ComponentType<ControlProps<K>>;
} = {
  button: ButtonControl,
  choices: ChoicesControl,
  image: ImageControl,
  input: InputControl,
  overflow: OverflowControl,
  picker: PickerControl,
  select: SelectControl,
  unknown: UnknownControl,
};

export function ControlView({
  control,
  id,
  label = "",
}: {
  readonly control: AppControl;
  readonly id: string;
  readonly label?: string;
}) {
  const View = CONTROL[control.kind] as ComponentType<
    ControlProps<ControlKind>
  >;
  return <View control={control} id={id} label={label} />;
}
