import type { OrganizationSettings } from "@avazal/schema/organization";
import { Switch } from "@avazal/ui/components/switch";
import { SettingsRow } from "@/components/settings/settings-row";
import { useDomainJoin } from "@/settings/use-domain-join";

const SWITCH_ID = "domain-join";

export function DomainJoinRow({
  settings,
}: {
  readonly settings: OrganizationSettings;
}) {
  const { view, error, toggle } = useDomainJoin(settings);
  return (
    <SettingsRow
      control={
        <Switch
          checked={view.checked}
          disabled={view.disabled}
          id={SWITCH_ID}
          onCheckedChange={toggle}
        />
      }
      description={
        <>
          {view.description}
          {error ? (
            <span className="mt-1 block text-destructive" role="alert">
              {error}
            </span>
          ) : null}
        </>
      }
      htmlFor={SWITCH_ID}
      title={view.title}
    />
  );
}
