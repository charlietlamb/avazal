import { Icon } from "@/ledger/components/icon/icon";
import {
  ACCESS_LEVEL_OPTIONS,
  ACCESS_ROWS,
} from "@/ledger/features/settings/api-keys/access-options";
import { createKeyFormOptions } from "@/ledger/features/settings/api-keys/create-key-form-options";
import { withForm } from "@/ledger/hooks/form/use-ledger-form";

export const AccessList = withForm({
  ...createKeyFormOptions,
  render: ({ form }) => (
    <div className="flex flex-col gap-2">
      <span className="flex h-6 shrink-0 items-center font-medium text-ink text-label/4.5">
        Access
      </span>
      <div className="flex flex-col rounded-lg shadow-[inset_0_0_0_0.5px_var(--color-border)]">
        {ACCESS_ROWS.map((row) => (
          <div
            className="flex h-11 shrink-0 items-center gap-2.5 px-3 not-last:shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]"
            key={row.area}
          >
            <Icon className="text-icon" glyph={row.glyph} />
            <span className="grow basis-0 font-medium text-ink text-label/4.5">
              {row.label}
            </span>
            <form.AppField name={`access.${row.area}`}>
              {(field) => (
                <field.SegmentedField
                  aria-label={`${row.label} access`}
                  options={ACCESS_LEVEL_OPTIONS}
                />
              )}
            </form.AppField>
          </div>
        ))}
      </div>
    </div>
  ),
});
