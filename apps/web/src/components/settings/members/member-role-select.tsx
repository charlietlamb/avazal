import type { OrganizationRole } from "@avazal/schema/organization";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { ROLE_LABELS } from "@/settings/member-access";

export function MemberRoleSelect({
  label,
  onChange,
  options,
  role,
}: {
  readonly label: string;
  readonly onChange: (role: OrganizationRole) => void;
  readonly options: readonly OrganizationRole[];
  readonly role: OrganizationRole;
}) {
  if (options.length === 0) {
    return (
      <span className="w-28 px-3.5 text-[13px] text-ink-muted leading-5">
        {ROLE_LABELS[role]}
      </span>
    );
  }
  return (
    <Select
      items={ROLE_LABELS}
      onValueChange={(next) => {
        if (next && next !== role) {
          onChange(next as OrganizationRole);
        }
      }}
      value={role}
    >
      <SelectTrigger
        aria-label={label}
        className="w-28 justify-between font-normal text-[13px]"
        size="sm"
        variant="ghost"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {ROLE_LABELS[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
