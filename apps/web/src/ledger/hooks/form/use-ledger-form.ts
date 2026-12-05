import { fieldContext, formContext } from "@avazal/ui/hooks/form/form-context";
import { createFormHook } from "@tanstack/react-form";
import { SegmentedField } from "@/ledger/components/form/segmented-field";
import { SelectField } from "@/ledger/components/form/select-field";
import { SwitchField } from "@/ledger/components/form/switch-field";
import { TextField } from "@/ledger/components/form/text-field";

export const { useAppForm: useLedgerForm, withForm } = createFormHook({
  fieldComponents: { SegmentedField, SelectField, SwitchField, TextField },
  fieldContext,
  formContext,
  formComponents: {},
});
