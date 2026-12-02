import { fieldErrorId, showsFieldError } from "@avazal/ui/lib/form/field-state";
import type { AnyFieldApi } from "@tanstack/react-form";

export function FieldInfo({ field }: { field: AnyFieldApi }) {
  if (!showsFieldError(field)) {
    return null;
  }

  const error = field.state.meta.errors[0];
  return (
    <p className="text-destructive text-xs" id={fieldErrorId(field.name)}>
      {typeof error === "string" ? error : error?.message}
    </p>
  );
}
