import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { InlineError } from "@/components/errors/inline-error";
import { CheckIcon } from "@/components/icons/app-icons";
import { PickerList } from "@/components/pickers/picker-list";
import { SETTINGS_SELECT_TRIGGER } from "@/components/settings/forms/option-select";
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
  const teammates = (organization.data?.members ?? []).filter(
    (member) => member.userId !== me
  );
  const names = value.map(
    (id) =>
      teammates.find((member) => member.userId === id)?.user.name ?? "Teammate"
  );
  const summary = value.length === 0 ? "No one chosen" : names.join(", ");
  return (
    <div className="flex items-center justify-between gap-4 px-3 pb-2.5">
      <span className="text-ink-muted text-xs">Chosen members</span>
      <Popover>
        <PopoverTrigger
          aria-label="Chosen members"
          className={cn(
            buttonVariants({ size: "sm", variant: "outline" }),
            SETTINGS_SELECT_TRIGGER
          )}
          disabled={disabled}
        >
          <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
          <CaretDownIcon className="pointer-events-none" />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="flex w-56 flex-col overflow-hidden p-1"
        >
          {organization.isError && organization.data === undefined ? (
            <InlineError
              error={organization.error}
              onRetry={() => organization.refetch()}
              subject="workspace members"
            />
          ) : (
            <PickerList
              onPick={(id) => {
                if (!disabled) {
                  onChange(
                    value.includes(id)
                      ? value.filter((memberId) => memberId !== id)
                      : [...value, id]
                  );
                }
              }}
              options={teammates.map((member) => ({
                id: member.userId,
                label: member.user.name || member.user.email,
                leading: value.includes(member.userId) ? (
                  <CheckIcon className="size-3.5 text-icon" />
                ) : null,
              }))}
              placeholder="Find a teammate"
              value={null}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
