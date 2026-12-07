import { withForm } from "@avazal/ui/hooks/form/use-app-form";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Switch } from "@/ledger/components/controls/switch";
import { Icon } from "@/ledger/components/icon/icon";
import { createKeyFormOptions } from "@/ledger/features/settings/api-keys/create-key-form-options";
import { scopeRows } from "@/ledger/features/settings/api-keys/scope-options";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export const ScopeList = withForm({
  ...createKeyFormOptions,
  render({ form }) {
    const { data: session } = useSuspenseQuery(sessionOptions());
    return (
      <div className="flex flex-col gap-1.5">
        <span className="font-medium text-xs leading-none">Access</span>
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
              <form.Field name={`scopes.${row.scope}`}>
                {(field) => (
                  <Switch
                    aria-label={row.label}
                    checked={field.state.value}
                    id={field.name}
                    onCheckedChange={field.handleChange}
                  />
                )}
              </form.Field>
            </div>
          ))}
        </div>
      </div>
    );
  },
});
