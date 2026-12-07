import type { Account } from "@/ledger/api/contract/person";
import type { SelectFieldOption } from "@/ledger/components/form/select-field";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { useLinkAccount } from "@/ledger/features/settings/people/use-link-account";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

export function UnlinkedRow({
  account,
  options,
}: {
  readonly account: Account;
  readonly options: readonly SelectFieldOption<string>[];
}) {
  const link = useLinkAccount();
  const form = useLedgerForm({
    defaultValues: { personId: null as string | null },
    onSubmit: ({ value }) =>
      value.personId === null
        ? undefined
        : link.mutateAsync({
            accountKey: account.key,
            personId: value.personId,
          }),
  });

  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center">
        <SourceIcon kind={account.kind} size={14} />
      </div>
      <span className="grow basis-0 text-ink-body text-label/4.5">
        {account.handle}
      </span>
      <form.AppField
        listeners={{ onChange: () => form.handleSubmit() }}
        name="personId"
      >
        {(field) => (
          <field.SelectField
            aria-label={`Link ${account.handle} to person`}
            className="w-40"
            options={options}
            placeholder="Link to person"
          />
        )}
      </form.AppField>
    </Settings.Item>
  );
}
