import { fieldContext, formContext } from "@avazal/ui/hooks/form/form-context";
import { createFormHook } from "@tanstack/react-form";
import { SegmentedField } from "@/components/form/segmented-field";
import { SelectField } from "@/components/form/select-field";
import { SwitchField } from "@/components/form/switch-field";
import { TextField } from "@/components/form/text-field";

export const { useAppForm: useLedgerForm, withForm } = createFormHook({
  fieldComponents: { SegmentedField, SelectField, SwitchField, TextField },
  fieldContext,
  formContext,
  formComponents: {},
});
