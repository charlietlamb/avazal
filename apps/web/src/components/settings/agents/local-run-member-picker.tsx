import { Button } from "@avazal/ui/components/buttons/button";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon } from "@/components/icons/app-icons";
import { PickerList } from "@/components/pickers/picker-list";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { fullOrganizationQuery } from "@/settings/api/settings-queries";

export function LocalRunMemberPicker({
  value,
  onChange,
  disabled,
}: {
  readonly value: readonly string[];
  readonly onChange: (members: readonly string[]) => void;
  readonly disabled: boolean;
}) {
  const organization = useQuery(fullOrganizationQuery);
  const me = useSessionUser()?.id;
  return (
    <SettingsQueryState noun="workspace members" query={organization}>
      {(workspace) => (
        <fieldset className="flex flex-col px-3 pb-2.5" disabled={disabled}>
          <p className="pb-2 text-ink-muted text-xs">
            You can always start runs. Choose teammates to allow:
          </p>
          {value.map((id) => (
            <Button
              key={id}
              onClick={() =>
                onChange(value.filter((memberId) => memberId !== id))
              }
              size="mail"
              variant="ghost"
            >
              {workspace.members.find((member) => member.userId === id)?.user
                .name ?? id}{" "}
              · Remove
            </Button>
          ))}
          <PickerList
            onPick={(id) =>
              onChange(
                value.includes(id)
                  ? value.filter((memberId) => memberId !== id)
                  : [...value, id]
              )
            }
            options={workspace.members
              .filter((member) => member.userId !== me)
              .map((member) => ({
                id: member.userId,
                label: member.user.name || member.user.email,
                leading: value.includes(member.userId) ? (
                  <CheckIcon className="size-3.5 text-icon" />
                ) : null,
              }))}
            placeholder="Find a teammate"
            value={null}
          />
        </fieldset>
      )}
    </SettingsQueryState>
  );
}
