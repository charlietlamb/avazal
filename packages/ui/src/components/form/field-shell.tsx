import {
  FieldInfo,
  fieldDescriptionId,
  fieldErrorId,
  showsFieldError,
} from "@avazal/ui/components/form/field-info";
import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import type { AnyFieldApi } from "@tanstack/react-form";
import type { ReactNode } from "react";

interface FieldControlProps {
  readonly "aria-describedby"?: string;
  readonly "aria-invalid": boolean;
}

export function FieldShell({
  children,
  className,
  description,
  field,
  hideLabel,
  label,
}: {
  readonly children: (control: FieldControlProps) => ReactNode;
  readonly className?: string;
  readonly description?: string;
  readonly field: AnyFieldApi;
  readonly hideLabel?: boolean;
  readonly label: string;
}) {
  const invalid = showsFieldError(field);
  const describedBy = [
    description === undefined ? null : fieldDescriptionId(field.name),
    invalid ? fieldErrorId(field.name) : null,
  ]
    .filter((id) => id !== null)
    .join(" ");

  return (
    <LabelledField
      className={className}
      description={description}
      hideLabel={hideLabel}
      htmlFor={field.name}
      label={label}
    >
      {children({
        "aria-describedby": describedBy === "" ? undefined : describedBy,
        "aria-invalid": invalid,
      })}
      <FieldInfo field={field} />
    </LabelledField>
  );
}
