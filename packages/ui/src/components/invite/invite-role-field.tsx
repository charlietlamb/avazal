import { SelectField } from "@avazal/ui/components/form/select-field";
import type { ComponentProps } from "react";

export function InviteRoleField({
  options,
}: Pick<ComponentProps<typeof SelectField>, "options">) {
  return <SelectField label="Role" options={options} size="default" />;
}
