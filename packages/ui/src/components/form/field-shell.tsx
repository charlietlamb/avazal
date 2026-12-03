import { FieldInfo } from "@avazal/ui/components/form/field-info";
import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import {
  fieldDescriptionId,
  fieldErrorId,
  showsFieldError,
} from "@avazal/ui/lib/form/field-state";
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
  label,
}: {
  readonly children: (control: FieldControlProps) => ReactNode;
  readonly className?: string;
  readonly description?: ReactNode;
  readonly field: AnyFieldApi;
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
