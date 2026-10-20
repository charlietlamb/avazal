import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/textarea";
import { useFieldContext } from "@avazal/ui/hooks/form-context";

interface TextareaFieldProps {
  description?: string;
  label: string;
  maxLength: number;
  placeholder?: string;
}

export function TextareaField({
  description,
  label,
  maxLength,
  placeholder,
}: TextareaFieldProps) {
  const field = useFieldContext<string>();
  const length = field.state.value.length;

  return (
    <FieldShell description={description} field={field} label={label}>
      {(control) => (
        <div className="grid gap-1">
          <Textarea
            {...control}
            id={field.name}
            maxLength={maxLength}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={placeholder}
            value={field.state.value}
          />
          <span className="justify-self-end text-muted-foreground text-xs tabular-nums">
            {length}/{maxLength}
          </span>
        </div>
      )}
    </FieldShell>
  );
}
