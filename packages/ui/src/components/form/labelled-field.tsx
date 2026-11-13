import { fieldDescriptionId } from "@avazal/ui/components/form/field-info";
import { Label } from "@avazal/ui/components/ui/label";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function LabelledField({
  children,
  className,
  description,
  htmlFor,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly description?: ReactNode;
  readonly htmlFor: string;
  readonly label: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>

      {description === undefined ? null : (
        <p
          className="text-muted-foreground text-xs"
          id={fieldDescriptionId(htmlFor)}
        >
          {description}
        </p>
      )}

      {children}
    </div>
  );
}
