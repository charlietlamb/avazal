import { useSuspenseQuery } from "@tanstack/react-query";
import { Icon } from "@/ledger/components/icon/icon";
import { createKeyFormOptions } from "@/ledger/features/settings/api-keys/create-key-form-options";
import { scopeRows } from "@/ledger/features/settings/api-keys/scope-options";
import { withForm } from "@/ledger/hooks/form/use-ledger-form";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export const ScopeList = withForm({
  ...createKeyFormOptions,
  render({ form }) {
    const { data: session } = useSuspenseQuery(sessionOptions());
    return (
      <div className="flex flex-col gap-2">
        <span className="flex h-6 shrink-0 items-center font-medium text-ink text-label/4.5">
          Access
        </span>
        <div className="flex flex-col rounded-lg shadow-[inset_0_0_0_0.5px_var(--color-border)]">
          {scopeRows(session.role).map((row) => (
            <div
              className="flex h-11 shrink-0 items-center gap-2.5 px-3 not-last:shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]"
              key={row.scope}
            >
              <Icon className="text-icon" glyph={row.glyph} />
              <span className="grow basis-0 font-medium text-ink text-label/4.5">
                {row.label}
              </span>
              <form.AppField name={`scopes.${row.scope}`}>
                {(field) => <field.SwitchField aria-label={row.label} />}
              </form.AppField>
            </div>
          ))}
        </div>
      </div>
    );
  },
});
