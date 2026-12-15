import type { ComponentProps } from "react";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsControlRow } from "@/components/settings/layout/settings-control-row";

export function OptionSelectRow<Value extends string | number>(
  select: ComponentProps<typeof OptionSelect<Value>>
) {
  return (
    <SettingsControlRow title={select.name}>
      <OptionSelect {...select} />
    </SettingsControlRow>
  );
}
