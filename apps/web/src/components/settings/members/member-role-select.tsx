import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { ROLE_LABELS } from "@/settings/members/member-access";

const TRIGGER =
  "h-7.5 w-30 rounded-control px-2.5 font-normal text-ink-muted text-label leading-5 tracking-normal shadow-line hover:bg-selected hover:text-ink-secondary disabled:opacity-100 [&_svg]:size-3 [&_svg]:text-ink-faint";

export function MemberRoleSelect({
  label,
  onChange,
  options,
  value,
}: {
  readonly label: string;
  readonly onChange: (role: OrganizationRole) => void;
  readonly options: readonly OrganizationRole[];
  readonly value: OrganizationRole;
}) {
  return (
    <Select
      disabled={options.length === 0}
      items={ROLE_LABELS}
      onValueChange={(next) => {
        const picked = options.find((option) => option === next);
        if (picked && picked !== value) {
          onChange(picked);
        }
      }}
      value={value}
    >
      <SelectTrigger aria-label={label} className={TRIGGER} variant="ghost">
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
