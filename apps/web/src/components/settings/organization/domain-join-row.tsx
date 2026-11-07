import type { OrganizationSettings } from "@avazal/schema/organization";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { useDomainJoin } from "@/settings/members/use-domain-join";

const SWITCH_ID = "domain-join";

export function DomainJoinRow({
  settings,
}: {
  readonly settings: OrganizationSettings;
}) {
  const { view, error, toggle } = useDomainJoin(settings);
  return (
    <List.Row>
      <List.Content>
        <List.Title>
          <label htmlFor={SWITCH_ID}>{view.title}</label>
        </List.Title>
        <List.Description>
          {view.description}
          {error ? (
            <span className="mt-1 block text-destructive" role="alert">
              {error}
            </span>
          ) : null}
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <Switch
          checked={view.checked}
          disabled={view.disabled}
          id={SWITCH_ID}
          onCheckedChange={toggle}
        />
      </SettingsLane>
    </List.Row>
  );
}
