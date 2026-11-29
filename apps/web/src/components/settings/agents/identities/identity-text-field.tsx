import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

export function IdentityTextField({
  form,
  label,
  maxLength,
  name,
  onValueChange,
  placeholder,
  prefix,
  serverError,
  validate,
}: {
  readonly form: IdentityForm;
  readonly label: string;
  readonly maxLength: number;
  readonly name: "handle" | "name";
  readonly onValueChange: (value: string) => void;
  readonly placeholder: string;
  readonly prefix?: string;
  readonly serverError: string | undefined;
  readonly validate: (value: string) => string | undefined;
}) {
  return (
    <form.Field
      name={name}
      validators={{ onSubmit: ({ value }) => validate(value) }}
    >
      {(field) => {
        const message =
          serverError ??
          (field.state.meta.isTouched ? field.state.meta.errors[0] : undefined);
        return (
          <LabelledField htmlFor={name} label={label}>
            <div className="relative">
              {prefix === undefined ? null : (
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint text-sm">
                  {prefix}
                </span>
              )}
              <Input
                aria-describedby={
                  message === undefined ? undefined : `${name}-error`
                }
                aria-invalid={message !== undefined}
                autoComplete="off"
                className={cn(prefix !== undefined && "pl-6.5")}
                id={name}
                maxLength={maxLength}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                  onValueChange(event.target.value);
                }}
                placeholder={placeholder}
                value={field.state.value}
              />
            </div>
            {message === undefined ? null : (
              <p className="text-destructive text-xs" id={`${name}-error`}>
                {message}
              </p>
            )}
          </LabelledField>
        );
      }}
    </form.Field>
  );
}
