import { SelectField } from "@avazal/ui/components/form/select-field";
import { SubmitButton } from "@avazal/ui/components/form/submit-button";
import { TextField } from "@avazal/ui/components/form/text-field";
import { TextareaField } from "@avazal/ui/components/form/textarea-field";
import { fieldContext, formContext } from "@avazal/ui/hooks/form-context";
import { createFormHook } from "@tanstack/react-form";

export const { useAppForm } = createFormHook({
  fieldComponents: {
    SelectField,
    TextField,
    TextareaField,
  },
  fieldContext,
  formComponents: {
    SubmitButton,
  },
  formContext,
});
