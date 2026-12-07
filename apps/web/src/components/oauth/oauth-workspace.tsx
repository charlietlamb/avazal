import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import type { Organization } from "@/components/oauth/oauth-types";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";

const label = (organization: Organization) => (
  <span className="flex min-w-0 items-center gap-2">
    <OrganizationLogo
      logo={organization.logo}
      metadata={organization.metadata}
      name={organization.name}
    />
    <span className="truncate">{organization.name}</span>
  </span>
);

export function OAuthWorkspace({
  onChange,
  organizations,
  value,
}: {
  readonly onChange: (organizationId: string) => void;
  readonly organizations: readonly Organization[];
  readonly value: string;
}) {
  const [only] = organizations;
  if (organizations.length === 1 && only !== undefined) {
    return label(only);
  }
  const options = organizations.map((organization) => ({
    label: label(organization),
    value: organization.id,
  }));
  return (
    <Select
      items={options}
      onValueChange={(next) => onChange(String(next ?? ""))}
      value={value}
    >
      <SelectTrigger
        aria-label="Workspace"
        className="-ml-2 w-fit min-w-0 max-w-full gap-2 px-2 font-normal"
        size="sm"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="w-auto min-w-56">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
