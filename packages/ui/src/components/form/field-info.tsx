import type { AnyFieldApi } from "@tanstack/react-form";

export const fieldErrorId = (name: string) => `${name}-error`;

export const fieldDescriptionId = (name: string) => `${name}-description`;

export const showsFieldError = (field: AnyFieldApi) =>
  field.state.meta.isTouched && field.state.meta.errors.length > 0;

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
