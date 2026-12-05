import { Button } from "@/ledger/components/controls/button";
import type { SelectFieldOption } from "@/ledger/components/form/select-field";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

export function ForgetRow({
  label,
  placeholder,
  options,
}: {
  readonly label: string;
  readonly options: readonly SelectFieldOption<string>[];
  readonly placeholder: string;
}) {
  const form = useLedgerForm({
    defaultValues: { target: null as string | null },
  });

  return (
    <Settings.Row className="gap-2" label={label}>
      <form.AppField name="target">
        {(field) => (
          <field.SelectField
            aria-label={label}
            className="w-45"
            options={options}
            placeholder={placeholder}
          />
        )}
      </form.AppField>
      <Button variant="danger">Forget</Button>
    </Settings.Row>
  );
}
