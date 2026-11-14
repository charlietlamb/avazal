import { SelectField } from "@avazal/ui/components/form/select-field";
import { SwitchField } from "@avazal/ui/components/form/switch-field";
import { TextField } from "@avazal/ui/components/form/text-field";
import { fieldContext, formContext } from "@avazal/ui/hooks/form/form-context";
import { createFormHook } from "@tanstack/react-form";

export const { useAppForm } = createFormHook({
  fieldComponents: {
    SelectField,
    SwitchField,
    TextField,
  },
  fieldContext,
  formComponents: {},
  formContext,
});
